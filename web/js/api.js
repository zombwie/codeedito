// RustBuddy API client
const base = (window.RB_CONFIG && window.RB_CONFIG.apiBase) || '';

async function request(method, path, body, opts = {}) {
  const headers = { 'Accept': 'application/json' };
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, {
    method,
    credentials: 'include',
    headers,
    body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
  });
  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error || res.statusText);
    err.status = res.status;
    err.body = data;
    throw err;
  }
  return data;
}

export const api = {
  get:    (p) => request('GET', p),
  post:   (p, b) => request('POST', p, b),
  patch:  (p, b) => request('PATCH', p, b),
  put:    (p, b) => request('PUT', p, b),
  delete: (p, b) => request('DELETE', p, b),
};

// WebSocket helper for live events
export function openWebSocket(onMessage) {
  const wsBase = (window.RB_CONFIG && window.RB_CONFIG.wsBase) || location.origin.replace(/^http/, 'ws');
  let ws;
  let alive = true;
  let pingTimer = null;
  function connect() {
    ws = new WebSocket(wsBase + '/ws');
    ws.onopen = () => {
      pingTimer = setInterval(() => { try { ws.send(JSON.stringify({ type: 'ping' })); } catch (_) {} }, 30000);
    };
    ws.onmessage = (e) => {
      try { onMessage(JSON.parse(e.data)); } catch (_) {}
    };
    ws.onclose = () => {
      clearInterval(pingTimer);
      if (alive) setTimeout(connect, 2000);
    };
    ws.onerror = () => { try { ws.close(); } catch (_) {} };
  }
  connect();
  return {
    close() { alive = false; clearInterval(pingTimer); try { ws.close(); } catch (_) {} },
  };
}
