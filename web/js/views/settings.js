import { api } from '../api.js';
import { h, clear, toast, modal, fmtTime } from '../util.js';

export async function renderSettings(root, ctx) {
  clear(root);

  // Profile
  const profile = h('div', { class: 'card' });
  profile.appendChild(h('h3', {}, 'Profile'));
  const pf = h('form', { onSubmit: async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = {};
    for (const [k, v] of f.entries()) if (v) body[k] = v;
    if (body.password && !body.current_password) { toast('Provide current password', 'error'); return; }
    try { await api.patch('/api/users/me', body); toast('Saved', 'success'); }
    catch (err) { toast(err.body?.error || 'failed', 'error'); }
  } }, [
    fld('Display name', 'display_name', { value: ctx.state.user.display_name || '' }),
    fld('Steam ID (optional)', 'steam_id', { value: ctx.state.user.steam_id || '' }),
    h('hr', { style: { borderColor: 'var(--line)', margin: '14px 0' } }),
    fld('Current password', 'current_password', { type: 'password', autocomplete: 'current-password' }),
    fld('New password (8+ chars)', 'password', { type: 'password', autocomplete: 'new-password' }),
    h('button', { class: 'btn primary', type: 'submit' }, 'Save changes'),
  ]);
  profile.appendChild(pf);
  root.appendChild(profile);

  // Push notifications
  const push = h('div', { class: 'card', style: { marginTop: '14px' } }, [h('h3', {}, 'Browser push notifications')]);
  const pushBtn = h('button', { class: 'btn primary', onClick: async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      const cfg = await api.get('/api/config');
      if (!cfg.vapidPublicKey) { toast('Push not configured on server', 'error'); return; }
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(cfg.vapidPublicKey) });
      await api.post('/api/users/push/subscribe', sub.toJSON());
      toast('Push enabled', 'success');
    } catch (err) { toast('Push setup failed: ' + err.message, 'error'); }
  } }, 'Enable push on this device');
  push.appendChild(pushBtn);
  root.appendChild(push);

  // API tokens
  const tok = h('div', { class: 'card', style: { marginTop: '14px' } }, [h('h3', {}, 'API tokens (Chrome extension, integrations)')]);
  const tokList = h('div', {}, 'Loading…');
  tok.appendChild(tokList);
  tok.appendChild(h('button', { class: 'btn primary', style: { marginTop: '10px' }, onClick: createToken }, '+ Create token'));
  root.appendChild(tok);

  // Billing
  const bill = h('div', { class: 'card', style: { marginTop: '14px' } }, [
    h('h3', {}, `Plan: ${ctx.state.user.plan}`),
    h('div', { class: 'row', style: { gap: '8px' } }, [
      h('button', { class: 'btn primary', onClick: () => upgrade('pro') }, 'Upgrade to Pro'),
      h('button', { class: 'btn', onClick: () => upgrade('elite') }, 'Upgrade to Elite'),
      h('button', { class: 'btn ghost', onClick: portal }, 'Manage subscription'),
    ]),
  ]);
  root.appendChild(bill);

  // Danger zone
  const danger = h('div', { class: 'card', style: { marginTop: '14px', borderColor: 'rgba(244,63,94,.4)' } }, [
    h('h3', {}, 'Danger zone'),
    h('button', { class: 'btn danger', onClick: async () => {
      if (!confirm('Delete account? This cannot be undone.')) return;
      await api.delete('/api/users/me'); location.href = '/';
    } }, 'Delete account'),
  ]);
  root.appendChild(danger);

  async function loadTokens() {
    const r = await api.get('/api/users/tokens');
    clear(tokList);
    if (!r.tokens.length) { tokList.appendChild(h('div', { class: 'muted' }, 'No tokens yet.')); return; }
    tokList.appendChild(h('table', {}, [
      h('thead', {}, h('tr', {}, [h('th', {}, 'Name'), h('th', {}, 'Last used'), h('th', {}, 'Created'), h('th', {}, '')])),
      h('tbody', {}, r.tokens.map(t => h('tr', {}, [
        h('td', {}, t.name),
        h('td', {}, t.last_used_at ? fmtTime(t.last_used_at) : '—'),
        h('td', {}, fmtTime(t.created_at)),
        h('td', {}, h('button', { class: 'btn sm danger', onClick: async () => { await api.delete(`/api/users/tokens/${t.id}`); loadTokens(); } }, 'Revoke')),
      ]))),
    ]));
  }
  loadTokens();

  function createToken() {
    const name = prompt('Token name (e.g. "Chrome extension")', 'extension');
    if (!name) return;
    api.post('/api/users/tokens', { name }).then(r => {
      modal({
        title: 'Token created',
        content: h('div', {}, [
          h('p', {}, 'Copy this now — it will not be shown again:'),
          h('code', { style: { display: 'block', padding: '10px', background: 'var(--bg-3)', borderRadius: '8px', wordBreak: 'break-all' } }, r.token),
        ]),
        confirmText: 'Done',
        onConfirm: () => loadTokens(),
      });
    });
  }
}

async function upgrade(plan) {
  try {
    const r = await api.post('/api/billing/checkout', { plan });
    if (r.url) location.href = r.url;
  } catch (err) {
    toast('Checkout unavailable: ' + (err.body?.error || err.message), 'error');
  }
}
async function portal() {
  try { const r = await api.post('/api/billing/portal', {}); if (r.url) location.href = r.url; }
  catch (err) { toast('Portal unavailable', 'error'); }
}

function fld(label, name, attrs = {}) {
  return h('div', { class: 'field' }, [h('label', {}, label), h('input', Object.assign({ name }, attrs))]);
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}
