import { useEffect, useRef, useState } from 'react';
import { api, post, del } from '../api.js';
import { createClient, loginClient } from '../vonage.js';
import { Header, LoginCard, Notice, Dialer, Button, Empty, Status, NameCard, OnCallModal } from '../components.jsx';

export default function Agent() {
  const agentName = decodeURIComponent(window.location.pathname.split('/')[2] || '');
  const [authenticated, setAuthenticated] = useState(false);
  const [client, setClient] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [job, setJob] = useState(null);
  const [dialNumber, setDialNumber] = useState('');
  const [incoming, setIncoming] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sdkError, setSdkError] = useState('');
  const [outboundCallId, setOutboundCallId] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const refreshInProgress = useRef(false);
  const [pollingEnabled, setPollingEnabled] = useState(false);

  async function signIn(password) {
    const result = await post('/api/auth/agent', { agentName, password });
    const nextClient = createClient();
    nextClient.on('callInvite', (callId, from) => {setIncoming({ callId, from }); setIsAnswered(false);});
    nextClient.on('callInviteCancel', () => {setIncoming(null);});
    nextClient.on('sessionError', (err) =>
      setSdkError(err?.message || 'Client SDK session error')
    );
    nextClient.on('callHangup', () => {
      setIncoming(null);
      setOutboundCallId(null);
      setMessage('')
      refresh();
    });
    await loginClient(nextClient, result.jwt);
    setClient(nextClient);
    setAuthenticated(true);
  }

  async function refresh({ silent = false } = {}) {
    // Prevent a timer tick from racing with a manual refresh or an action refresh.
    if (refreshInProgress.current) return;
    refreshInProgress.current = true;

    try {
      const [customersResponse, jobResponse] = await Promise.all([
        api(`/api/agents/${encodeURIComponent(agentName)}/customers`),
        api(`/api/agents/${encodeURIComponent(agentName)}/job`)
      ]);

      setCustomers(customersResponse.items);
      setJob(jobResponse.job);
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      refreshInProgress.current = false;
    }
  }

  useEffect(() => {
    if (job?.status === 'completed') {
      setPollingEnabled(false);
    }
  }, [job]);

  useEffect(() => {
    if (!authenticated || (!pollingEnabled && !outboundCallId)) return undefined;

    refresh({ silent: true });

    const timer = window.setInterval(() => {
      console.log("start refresh...")
      refresh({ silent: true });
    }, 2000);

    return () => window.clearInterval(timer);
  }, [authenticated, agentName, pollingEnabled, outboundCallId]);

  useEffect(() => {
    if (authenticated) refresh();
  }, [authenticated]);

  async function addCustomer(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');
    const input = event.currentTarget.elements.phoneNumber;
    try {
      await post(`/api/agents/${encodeURIComponent(agentName)}/customers`, {
        phoneNumber: input.value
      });
      input.value = '';
      setMessage('Customer added.');
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function upload(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const result = await post(
        `/api/agents/${encodeURIComponent(agentName)}/customers/upload`,
        form
      );
      const ignored = result.ignored
        .map((item) => `${item.value || '(empty)'} - ${item.reason}`)
        .join(', ');
      setMessage(
        `${result.addedCount} number${result.addedCount === 1 ? '' : 's'} added. ${result.ignoredCount} number${result.ignoredCount === 1 ? '' : 's'} ignored.${ignored ? ` ${ignored}` : ''}`
      );
      formElement.reset();
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function requestPermission(number) {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await post(`/api/agents/${encodeURIComponent(agentName)}/customers/${number}/permission`);
      setMessage('Permission request sent.');
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

    async function removePhoneNumber(number) {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await del(`/api/agents/${encodeURIComponent(agentName)}/customers/${number}`);
      setMessage(`Phone Number ${number} removed.`);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function directCall(number) {
    if (!client) return setError('Client SDK is not connected');
    setBusy(true);
    setMessage('');
    setError('');
    let call;
    try {
      const result = await post(`/api/agents/${encodeURIComponent(agentName)}/calls/direct`, {
        customerNumber: number
      });
      call = result.call;
      const vonageCallId = await client.serverCall({
        to: number,
        customerNumber: number,
        agentName,
        workflowType: 'direct',
        callId: call.id
      });
      setMessage(`Calling ${number}.`);
      setOutboundCallId(vonageCallId)
    } catch (err) {
      if (call) {
        await post(`/api/agents/${encodeURIComponent(agentName)}/calls/${call.id}/failed`).catch(
          () => {}
        );
      }
      setError(err.message || 'Client SDK call failed');
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  async function trigger() {
    setBusy(true);
    setError('');
    try {
      const result = await post(`/api/agents/${encodeURIComponent(agentName)}/trigger`, {
        customers
      });
      setJob(result.job);
      setPollingEnabled(true);
      setMessage(
        result.job.queue.length
          ? 'Sequential calling started.'
          : 'No approved customers to call.'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    try {
      const result = await post(`/api/agents/${encodeURIComponent(agentName)}/stop`);
      setJob(result.job);
      setMessage('Sequential job stopped.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function answer() {
    setBusy(true);
    try {
      await client.answer(incoming.callId);
      setIsAnswered(true);
    } catch (err) {
      setSdkError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    setBusy(true);
    try {
      await client.reject(incoming.callId);
      setIncoming(null);
    } catch (err) {
      setSdkError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function hangup(callId) {
    setBusy(true);
    try {
      await client.hangup(callId);
      setOutboundCallId(null);
      setIncoming(null);
      setMessage('')
    } catch (err) {
      setSdkError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!authenticated) {
    if (agentName && agentName !== '') {
        return <LoginCard title="Agent sign in" agentName={agentName} onLogin={signIn}/>;
    }
    return <NameCard title="Agent Name" />;
  }

  const running = job?.status === 'running';
  return (
    <div className="shell">
      <Header
        title={`Agent: ${agentName}`}
        subtitle="Outbound WhatsApp calling workspace"
        onLogout={() => {
          post('/api/auth/agents/logout');
          setAuthenticated(false);
          setClient(null);
        }}
      />
      <main className="content">
        <Notice message={message} clearMessage={() => setMessage('')} />
        <Notice message={error || sdkError} clearMessage={error ? () => setError('') : () => setSdkError('')} error />
        {/* {incoming && (
          <section className="card incoming">
            <div>
              <div className="eyebrow">Incoming Call</div>
              <h2>Customer: {incoming.from || 'Unknown'}</h2>
            </div>
            <div className="button-row">
              <Button onClick={answer}>Answer</Button>
              <button className="button danger" onClick={reject}>
                Reject
              </button>
            </div>
          </section>
        )} */}
        {incoming && (
          <OnCallModal
          customerName={incoming.from || 'Unknown'}
          onAnswer={answer}
          onHangUp={() => hangup(incoming.callId)}
          onReject={reject}
          isAnswered={isAnswered}
          disabled={busy} 
          />
        )}
        <div className="grid two">
          <Dialer
            value={dialNumber}
            setValue={setDialNumber}
            onCall={() => directCall(dialNumber)}
            disabled={busy}
            isCalling={outboundCallId}
            onHangUp={() => hangup(outboundCallId)}
          />
          <section className="card">
            <div className="section-heading">
              <h2>Customer import</h2>
            </div>
            <form className="inline-form" onSubmit={addCustomer}>
              <input
                name="phoneNumber"
                placeholder="6591234567"
                inputMode="numeric"
                pattern="[0-9]+"
                required
              />
              <Button disabled={busy}>Add</Button>
            </form>
            <form className="upload-form" onSubmit={upload}>
              <input type="file" name="file" accept=".csv,text/csv" required />
              <Button disabled={busy}>Upload CSV</Button>
            </form>
            <p className="muted">
              Numbers must use digits only, without +. Each CSV row is processed independently.
            </p>
          </section>
        </div>
        <section className="card table-card">
          <div className="section-heading">
            <div>
              <h2>Customers</h2>
              <p className="muted">Direct calls can be made regardless of permission status.</p>
            </div>
            <Button onClick={refresh} disabled={busy}>
              Refresh
            </Button>
          </div>
          {customers.length === 0 ? (
            <Empty text="No customers. Add a number or upload a CSV." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Phone number</th>
                    {/* <th>Permission</th> */}
                    <th>Call status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer) => (
                    <tr key={customer.phoneNumber}>
                      <td>{customer.phoneNumber}</td>
                      {/* <td>
                        <Status>{customer.permissionStatus}</Status>
                      </td> */}
                      <td>
                        <Status>{customer.callStatus || 'idle'}</Status>
                      </td>
                      <td>
                        <div  className="button-row">
                          {customer.permissionStatus === 'approved' ? (
                            <Button
                              disabled={busy}
                              onClick={() => directCall(customer.phoneNumber)}
                            >
                              Call
                            </Button>
                          ) : (
                            <Button
                              disabled={busy}
                              onClick={() => requestPermission(customer.phoneNumber)}
                            >
                              Request Permission
                            </Button>
                          )}
                          <Button
                              disabled={busy}
                              onClick={() => removePhoneNumber(customer.phoneNumber)}
                              className="button secondary"
                            >
                              Remove
                            </Button>
                          </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="card job-card">
          <div className="section-heading">
            <div>
              <h2>Sequential job</h2>
              <p className="muted">Only approved customers are called, one at a time.</p>
            </div>
            <Status>{job?.status || 'idle'}</Status>
          </div>
          <div className="job-details">
            <span>Queue: {job ? `${job.position}/${job.queue.length}` : '0/0'}</span>
            <span>Current: {job?.currentCallId || 'None'}</span>
            <span>{job?.stopReason || ''}</span>
          </div>
          <div className="button-row">
            <Button disabled={busy || running} onClick={trigger}>
              Trigger
            </Button>
            <button className="button danger" disabled={busy || !running} onClick={stop}>
              Stop
            </button>
            <Button className="button secondary" disabled={busy} onClick={refresh}>
              Refresh
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}