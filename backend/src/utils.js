import crypto from 'node:crypto';

export const createId = (prefix) => `${prefix}_${crypto.randomUUID()}`;

export function parseJson(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'object') return value;

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function nowIso() {
  return new Date().toISOString();
}

export function safeError(error) {
  return error?.response?.data?.message || error?.message || 'Unexpected Vonage error';
}
