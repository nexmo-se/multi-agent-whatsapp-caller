import jwt from 'jsonwebtoken';
import { config } from './config.js';

const COOKIE_AGENT = 'waba_auth_agent';
const COOKIE_DASHBOARD = 'waba_auth_dashboard';

export function issueSession(res, payload) {
  const role = payload.role || "agent"
  const token = jwt.sign(payload, config.sessionSecret, { expiresIn: '12h' });
  res.cookie(role == "dashboard" ? COOKIE_DASHBOARD : COOKIE_AGENT, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv === 'production',
    maxAge: 12 * 60 * 60 * 1000
  });
}

export function clearSession(res) {
  res.clearCookie(COOKIE_AGENT);
  res.clearCookie(COOKIE_DASHBOARD);
}

export function readSession(req) {
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null;
  const isDashboard = req.url.includes('/dashboard') 
  const token = isDashboard ? req.cookies?.[COOKIE_DASHBOARD] :  req.cookies?.[COOKIE_AGENT]|| bearer;
  if (!token) return null;

  try {
    return jwt.verify(token, config.sessionSecret);
  } catch {
    return null;
  }
}

export function requireDashboard(req, res, next) {
  const session = readSession(req);
  if (!session || session.role !== 'dashboard') {
    return res.status(401).json({ error: 'Dashboard authentication required' });
  }
  req.session = session;
  next();
}

export function requireAgent(req, res, next) {
  const session = readSession(req);
  if (!session || session.role !== 'agent') {
    return res.status(401).json({ error: 'Agent authentication required' });
  }
  if (session.agentName !== req.params.agentName) {
    return res.status(403).json({ error: 'Agent is not authorized for this resource' });
  }
  req.session = session;
  next();
}
