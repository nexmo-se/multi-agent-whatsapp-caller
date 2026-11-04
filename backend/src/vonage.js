import { tokenGenerate } from '@vonage/jwt';
import { config, publicUrl } from './config.js';
import { safeError } from './utils.js';

const API = 'https://api.vonage.com';

function requireCredentials() {
  if (!config.applicationId || !config.privateKey) {
    throw new Error('Vonage application credentials are not configured');
  }
}

function appToken() {
  requireCredentials();
  return tokenGenerate(config.applicationId, config.privateKey, {});
}

async function vonageFetch(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${appToken()}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { message: text };
  }
  if (!response.ok) {
    const error = new Error(
      body?.message || body?.title || `Vonage request failed (${response.status})`
    );
    error.status = response.status;
    error.body = body;
    throw error;
  }
  return body;
}

export async function ensureVonageUser(username) {
  requireCredentials();
  try {
    return await vonageFetch(`/v1/users/${encodeURIComponent(username)}`);
  } catch (error) {
    if (error.status !== 404) throw error;
    try {
      return await vonageFetch('/v1/users', {
        method: 'POST',
        body: JSON.stringify({ name: username, display_name: username })
      });
    } catch (createError) {
      // A concurrent login may have created the same user. Make the operation idempotent.
      if (createError.status === 409) {
        return vonageFetch(`/v1/users/${encodeURIComponent(username)}`);
      }
      throw createError;
    }
  }
}

export function clientJwt(username) {
  requireCredentials();
  return tokenGenerate(config.applicationId, config.privateKey, {
    subject: username,
    acl: {
      '/*/users/**': {},
      '/*/conversations/**': {},
      '/*/sessions/**': {},
      '/*/devices/**': {},
      '/*/image/**': {},
      '/*/media/**': {},
      '/*/push/**': {},
      '/*/knocking/**': {},
      '/*/legs/**': {}
    }
  });
}

export async function sendPermissionRequest(customerNumber) {
  if (!config.whatsappFrom) throw new Error('WHATSAPP_FROM is not configured');
  return vonageFetch('/v1/messages', {
    method: 'POST',
    body: JSON.stringify({
      from: config.whatsappFrom,
      to: customerNumber,
      channel: 'whatsapp',
      message_type: 'custom',
      custom: {
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text: 'ABC would like permission to call you on WhatsApp. Do you allow this call?' },
          action: {
            buttons: [
              { type: 'reply', reply: { id: 'allow', title: 'Allow' } },
              { type: 'reply', reply: { id: 'deny', title: 'Deny' } }
            ]
          }
        }
      }
    })
  });
}

export async function createWhatsAppCall({ agentName, customerNumber, workflowType, callId }) {
  if (!config.whatsappFrom) throw new Error('WHATSAPP_FROM is not configured');
  const callbacks = {
    answer_url: [publicUrl('/answer')],
    event_url: [publicUrl('/event')]
  };
  return vonageFetch('/v1/calls', {
    method: 'POST',
    body: JSON.stringify({
      ...callbacks,
      from: { type: 'whatsapp', number: config.whatsappFrom },
      to: [{ type: 'whatsapp', number: customerNumber }],
      custom_data: { agentName, customerNumber, workflowType, callId }
    })
  });
}

export async function hangupCall(uuid) {
  if (!uuid) return;
  return vonageFetch(`/v1/calls/${encodeURIComponent(uuid)}`, {
    method: 'PUT',
    body: JSON.stringify({ action: 'hangup' })
  });
}

export async function downloadProtectedResource(url) {
  requireCredentials();
  const response = await fetch(url, { headers: { Authorization: `Bearer ${appToken()}` } });
  if (!response.ok) {
    const error = new Error(`Vonage resource unavailable (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return response;
}

export function publicVonageError(error) {
  return safeError(error);
}
