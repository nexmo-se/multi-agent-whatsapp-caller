import Dashboard from './pages/dashboard.jsx';
import Agent from './pages/agent.jsx';

export default function App() {
  const path = window.location.pathname;
  return path === '/dashboard' || path === '/dashboard/' ? (
    <Dashboard />
  ) : path === '/agent' || /^\/agent\/[^/]+\/?$/.test(path) ? (
    <Agent />
  ) : (
    <main className="login-page">
      <section className="card">
        <h1>WealthBridge WhatsApp Calling</h1>
        <p>
          Open <a className="link" href="/dashboard">Dashboard</a> or an{' '}
          <a className="link" href="/agent">agent workspace</a>.
        </p>
      </section>
    </main>
  );
}
