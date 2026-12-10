let csrfToken = '';
export const setCsrfToken = (value) => { csrfToken = value || ''; };

export async function api(path, { method = 'GET', body, signal } = {}) {
  const requestToken = csrfToken;
  let response;
  const binary = body instanceof Blob;
  try {
    response = await fetch('/api' + path, { method, credentials: 'same-origin', signal: signal || AbortSignal.timeout(8000), headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': binary ? body.type : 'application/json' } : {}), ...(!['GET','HEAD'].includes(method) ? { 'X-CSRF-Token': csrfToken } : {}) }, body: body === undefined ? undefined : binary ? body : JSON.stringify(body) });
  } catch (failure) {
    if (signal?.aborted) throw failure;
    const timedOut = failure.name === 'TimeoutError';
    const error = new Error(timedOut
      ? 'The server took too long to respond. Check the connection and try again. Before repeating a submission, check whether it was saved.'
      : 'Cannot reach the local server. Check your network connection and ask the administrator to check the server.');
    error.code = timedOut ? 'REQUEST_TIMEOUT' : 'NETWORK_UNAVAILABLE';
    throw error;
  }
  let result;
  try { result = await response.json(); } catch { throw new Error('The server returned an invalid response.'); }
  if (!response.ok || !result.success) {
    const error = new Error(result.message || 'Request failed.');
    error.status = response.status;
    error.code = result.error?.code;
    error.fields = result.error?.fields;
    error.requestId = response.headers?.get('X-Request-ID') || undefined;
    if (response.status >= 500 && error.requestId) error.message += ` Reference: ${error.requestId}`;
    // A late response from an old session must not invalidate a newer login.
    if (response.status === 401 && path !== '/auth/login' && requestToken && requestToken === csrfToken) window.dispatchEvent(new Event('session-expired'));
    throw error;
  }
  return result.data;
}
