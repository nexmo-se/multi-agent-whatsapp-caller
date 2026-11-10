export async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {})
    }
  });
  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) throw new Error(body?.error || `Request failed (${response.status})`);
  return body;
}

export const post = (path, body) =>
  api(path, {
    method: 'POST',
    body: body instanceof FormData ? body : JSON.stringify(body || {})
  });

export const del = (path, body) =>
  api(path, {
    method: 'DELETE',
  });

