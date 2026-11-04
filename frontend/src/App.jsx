import React, { useEffect, useMemo, useState } from 'react';
import { api, post } from './api.js';
import { createClient, loginClient } from './vonage.js';

function Notice({ message, error = false }) {
  return message ? (
    <div className={error ? 'notice error' : 'notice'}>{message}</div>
  ) : null;
}

function Button({ children, ...props }) {
  return (
    <button className="button" {...props}>
      {children}
    </button>
  );
}

function Status({ children }) {
  return (
    <span className={`status status-${String(children || 'idle').replace(/[^a-z0-9]+/g, '-')}`}>
      {children || 'idle'}
    </span>
  );
}

function LoginCard({ title, onLogin, agentName }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await onLogin(password);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <form className="card login-card" onSubmit={submit}>
        <div className="eyebrow">ABC / WhatsApp Calling</div>
        <h1>{title}</h1>
        {agentName && (
          <p className="muted">
            Agent: <strong>{agentName}</strong>
          </p>
        )}
        <label>
          Password
          <input
            autoFocus
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <Button disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</Button>
        <Notice message={error} error />
      </form>
    </main>
  );
}

function Header({ title, subtitle, onLogout }) {
  return (
    <header className="topbar">
      <div>
        <div className="eyebrow">ABC / WhatsApp Calling</div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {onLogout && (
        <button className="button secondary" onClick={onLogout}>
          Sign out
        </button>
      )}
    </header>
  );
}

function Dashboard() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [data, setData] = useState({
    items: [],
    page: 1,
    pageSize: 10,
    totalItems: 0,
    totalPages: 1
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);

  async function refresh(page = data.page) {
    setLoading(true);
    setError('');
    try {
      setData(await api(`/api/dashboard/calls?page=${page}&pageSize=10`));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function login(password) {
    await post('/api/auth/dashboard', { password });
    setLoggedIn(true);
  }

  useEffect(() => {
    if (loggedIn) refresh(1);
  }, [loggedIn]);

  async function clearEverything() {
    setClearOpen(false);
    setLoading(true);
    try {
      await post('/api/dashboard/clear');
      await refresh(1);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (!loggedIn) return <LoginCard title="Dashboard sign in" onLogin={login} />;

  return (
    <div className="shell">
      <Header
        title="Call dashboard"
        subtitle="All agents · newest activity first"
        onLogout={() => {
          post('/api/auth/logout');
          setLoggedIn(false);
        }}
      />
      <main className="content">
        <div className="toolbar">
          <Button onClick={() => refresh(data.page)} disabled={loading}>
            Refresh
          </Button>
          <button className="button danger" onClick={() => setClearOpen(true)}>
            Clear
          </button>
        </div>
        <Notice message={error} error />
        <section className="card table-card">
          <div className="section-heading">
            <div>
              <h2>Call activity</h2>
              <p className="muted">
                {data.totalItems} stored call{data.totalItems === 1 ? '' : 's'}
              </p>
            </div>
            {loading && <span className="muted">Loading…</span>}
          </div>
          {data.items.length === 0 ? (
            <Empty text="No call activity yet." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Agent</th>
                    <th>Customer</th>
                    <th>Language</th>
                    <th>Duration</th>
                    <th>Recording</th>
                    <th>Transcription</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((call) => (
                    <tr key={call.id}>
                      <td>{call.agentName}</td>
                      <td>{call.customerNumber}</td>
                      <td>{call.language || 'N/A'}</td>
                      <td>{call.duration == null ? 'N/A' : `${call.duration}s`}</td>
                      <td>
                        {call.recording ? (
                          <a
                            className="link"
                            href={`/api/recordings/${call.recording.id}/download`}
                          >
                            Download
                          </a>
                        ) : (
                          'N/A'
                        )}
                      </td>
                      <td>
                        {call.transcription ? (
                          <a
                            className="link"
                            href={`/api/transcriptions/${call.transcription.id}/download`}
                          >
                            Download
                          </a>
                        ) : (
                          'N/A'
                        )}
                      </td>
                      <td>
                        <Status>{call.status}</Status>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="pagination">
            <Button disabled={loading || data.page <= 1} onClick={() => refresh(data.page - 1)}>
              Previous
            </Button>
            <span>
              Page {data.page} of {data.totalPages}
            </span>
            <Button
              disabled={loading || data.page >= data.totalPages}
              onClick={() => refresh(data.page + 1)}
            >
              Next
            </Button>
          </div>
        </section>
      </main>
      {clearOpen && (
        <Modal
          title="Clear application data"
          onCancel={() => setClearOpen(false)}
          onConfirm={clearEverything}
        >
          This will clear all application data for all agents. Are you sure?
        </Modal>
      )}
    </div>
  );
}

function Empty({ text }) {
  return <div className="empty">{text}</div>;
}

function Modal({ title, children, onCancel, onConfirm }) {
  return (
    <div className="modal-backdrop">
      <section className="modal card">
        <h2>{title}</h2>
        <p>{children}</p>
        <div className="modal-actions">
          <Button className="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <button className="button danger" onClick={onConfirm}>
            Clear Everything
          </button>
        </div>
      </section>
    </div>
  );
}

function Dialer({ value, setValue, onCall, disabled }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

  return (
    <section className="card">
      <div className="section-heading">
        <h2>Dialer</h2>
        <Status>{disabled ? 'pending' : 'idle'}</Status>
      </div>
      <input
        className="number-display"
        inputMode="numeric"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 15))}
        placeholder="Customer WhatsApp number"
      />
      <div className="dialpad">
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            disabled={disabled}
            onClick={() => setValue((value + key).slice(0, 15))}
          >
            {key}
          </button>
        ))}
      </div>
      <div className="dialer-actions">
        <Button disabled={disabled || !value} onClick={onCall}>
          Call
        </Button>
        <button
          className="button secondary"
          disabled={disabled || !value}
          onClick={() => setValue(value.slice(0, -1))}
        >
          Backspace
        </button>
        <button
          className="button secondary"
          disabled={disabled || !value}
          onClick={() => setValue('')}
        >
          Clear
        </button>
      </div>
    </section>
  );
}

function Agent() {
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

  async function signIn(password) {
    const result = await post('/api/auth/agent', { agentName, password });
    const nextClient = createClient();
    nextClient.on('callInvite', (callId, from) => setIncoming({ callId, from }));
    nextClient.on('callInviteCancel', () => setIncoming(null));
    nextClient.on('sessionError', (err) =>
      setSdkError(err?.message || 'Client SDK session error')
    );
    nextClient.on('callHangup', () => {
      setIncoming(null);
      refresh();
    });
    await loginClient(nextClient, result.jwt);
    setClient(nextClient);
    setAuthenticated(true);
  }

  async function refresh() {
    try {
      const [customersResponse, jobResponse] = await Promise.all([
        api(`/api/agents/${encodeURIComponent(agentName)}/customers`),
        api(`/api/agents/${encodeURIComponent(agentName)}/job`)
      ]);
      setCustomers(customersResponse.items);
      setJob(jobResponse.job);
    } catch (err) {
      setError(err.message);
    }
  }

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
      event.currentTarget.reset();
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
      await client.serverCall({
        to: number,
        customerNumber: number,
        agentName,
        workflowType: 'direct',
        callId: call.id
      });
      setMessage(`Calling ${number}.`);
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
    try {
      await client.answer(incoming.callId);
      setIncoming(null);
    } catch (err) {
      setSdkError(err.message);
    }
  }

  async function reject() {
    try {
      await client.reject(incoming.callId);
      setIncoming(null);
    } catch (err) {
      setSdkError(err.message);
    }
  }

  if (!authenticated) {
    return <LoginCard title="Agent sign in" agentName={agentName} onLogin={signIn} />;
  }

  const running = job?.status === 'running';
  return (
    <div className="shell">
      <Header
        title={`Agent: ${agentName}`}
        subtitle="Outbound WhatsApp calling workspace"
        onLogout={() => {
          post('/api/auth/logout');
          setAuthenticated(false);
          setClient(null);
        }}
      />
      <main className="content">
        <Notice message={message} />
        <Notice message={error || sdkError} error />
        {incoming && (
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
        )}
        <div className="grid two">
          <Dialer
            value={dialNumber}
            setValue={setDialNumber}
            onCall={() => directCall(dialNumber)}
            disabled={busy}
          />
          <section className="card">
            <div className="section-heading">
              <h2>Customer import</h2>
              <Button onClick={refresh} disabled={busy}>
                Refresh
              </Button>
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
                    <th>Permission</th>
                    <th>Call status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer) => (
                    <tr key={customer.phoneNumber}>
                      <td>{customer.phoneNumber}</td>
                      <td>
                        <Status>{customer.permissionStatus}</Status>
                      </td>
                      <td>
                        <Status>{customer.callStatus || 'idle'}</Status>
                      </td>
                      <td>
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
            <Button className="secondary" disabled={busy} onClick={refresh}>
              Refresh
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}

export default function App() {
  const path = window.location.pathname;
  return path === '/dashboard' || path === '/dashboard/' ? (
    <Dashboard />
  ) : path.startsWith('/agent/') ? (
    <Agent />
  ) : (
    <main className="login-page">
      <section className="card">
        <h1>ABC WhatsApp Calling</h1>
        <p>
          Open <a className="link" href="/dashboard">Dashboard</a> or an{' '}
          <a className="link" href="/agent/testagent">agent workspace</a>.
        </p>
      </section>
    </main>
  );
}
