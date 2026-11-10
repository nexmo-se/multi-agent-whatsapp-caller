import { useEffect, useState } from 'react';
import { api, post } from '../api.js';
import { Button, Notice, Modal, LoginCard, Header, Empty, Status } from '../components.jsx';

export default function Dashboard() {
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
          post('/api/auth/dashboard/logout');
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
        <Notice message={error} clearMessage={() => setError('')} error />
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
                            target='_blank'
                            className="link"
                            href={`/api/dashboard/recordings/${call.recording.id}/download`}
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
                            target='_blank'
                            className="link"
                            href={`/api/dashboard/transcriptions/${call.transcription.id}/download`}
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