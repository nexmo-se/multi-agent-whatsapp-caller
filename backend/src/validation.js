const AGENT_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const NUMBER = /^[1-9][0-9]{7,14}$/;

export function validateAgentName(value) {
  return typeof value === 'string' && AGENT_NAME.test(value);
}

export function validateCustomerNumber(value) {
  if (typeof value !== 'string') return { valid: false, reason: 'invalid' };
  const number = value.trim();
  if (!NUMBER.test(number)) return { valid: false, reason: 'invalid' };
  return { valid: true, number };
}

export function normalizeCsvValue(value) {
  return String(value ?? '').trim().replace(/^\uFEFF/, '');
}

export const PERMISSION_STATUSES = new Set(['unknown', 'pending', 'approved', 'denied']);
export const CALL_STATUSES = new Set([
  'idle',
  'calling',
  'pending',
  'in-call',
  'completed',
  'failed',
  'rejected',
  'cancelled'
]);
export const TERMINAL_CALL_STATES = new Set([
  'completed',
  'failed',
  'rejected',
  'cancelled',
  'no-answer',
  'busy'
]);
