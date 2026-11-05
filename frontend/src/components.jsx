import { useState } from 'react';

export function Notice({ message, error = false }) {
  return message ? (
    <div className={error ? 'notice error' : 'notice'}>{message}</div>
  ) : null;
}

export function Button({ children, ...props }) {
  return (
    <button className="button" {...props}>
      {children}
    </button>
  );
}

export function Status({ children }) {
  return (
    <span className={`status status-${String(children || 'idle').replace(/[^a-z0-9]+/g, '-')}`}>
      {children || 'idle'}
    </span>
  );
}

export function LoginCard({ title, onLogin, agentName }) {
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
        <div className="eyebrow">WealthBridge / WhatsApp Calling</div>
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

export function Header({ title, subtitle, onLogout }) {
  return (
    <header className="topbar">
      <div>
        <div className="eyebrow">WealthBridge / WhatsApp Calling</div>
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

export function Empty({ text }) {
  return <div className="empty">{text}</div>;
}

export function Modal({ title, children, onCancel, onConfirm }) {
  return (
    <div className="modal-backdrop">
      <section className="modal card">
        <h2>{title}</h2>
        <p>{children}</p>
        <div className="modal-actions">
          <Button className="button secondary" onClick={onCancel}>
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

export function Dialer({ value, setValue, onCall, disabled }) {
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