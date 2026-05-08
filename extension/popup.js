// RustBuddy popup — talks to the user's RustBuddy server using a saved API token.

const $ = (s) => document.querySelector(s);

let cfg = { server: '', token: '' };
let servers = [];
let activeServerId = null;

async function loadConfig() {
  const r = await chrome.storage.sync.get(['server', 'token', 'lastServerId']);
  cfg.server = r.server || '';
  cfg.token = r.token || '';
  if (r.lastServerId) activeServerId = r.lastServerId;
}

async function api(path, opts = {}) {
  if (!cfg.server || !cfg.token) throw new Error('not_configured');
  const url = cfg.server.replace(/\/+$/, '') + path;
  const headers = Object.assign({ 'X-API-Token': cfg.token, 'Accept': 'application/json' }, opts.headers || {});
  if (opts.body && !(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (!res.ok) {
    const e = new Error('http_' + res.status); e.status = res.status; throw e;
  }
  return res.json();
}

function show(id) {
  ['login-view', 'server-view', 'loading-view'].forEach(v => $('#' + v).hidden = (v !== id));
}

async function init() {
  await loadConfig();
  $('#settings-btn').onclick = () => chrome.runtime.openOptionsPage();
  $('#open-options').onclick = () => chrome.runtime.openOptionsPage();
  if (!cfg.server || !cfg.token) { show('login-view'); return; }
  show('loading-view');
  try {
    const r = await api('/api/servers');
    servers = r.servers || [];
    if (!servers.length) {
      $('#status-pill').textContent = 'no servers';
      const main = document.querySelector('main');
      main.innerHTML = '<p>No servers paired yet. Open RustBuddy in your browser to pair one.</p>';
      return;
    }
    if (!activeServerId || !servers.find(s => s.id === activeServerId)) activeServerId = servers[0].id;
    populateServerSelect();
    show('server-view');
    bindTabs();
    await refreshActive();
  } catch (err) {
    if (err.status === 401) { show('login-view'); return; }
    document.querySelector('main').innerHTML = `<p>Failed to connect: ${err.message}</p>`;
  }
}

function populateServerSelect() {
  const sel = $('#server-select');
  sel.innerHTML = '';
  for (const s of servers) {
    const o = document.createElement('option');
    o.value = s.id; o.textContent = `${s.name} (${s.status || 'idle'})`;
    if (s.id === activeServerId) o.selected = true;
    sel.appendChild(o);
  }
  sel.onchange = async () => {
    activeServerId = parseInt(sel.value, 10);
    await chrome.storage.sync.set({ lastServerId: activeServerId });
    refreshActive();
  };
}

async function refreshActive() {
  const s = servers.find(x => x.id === activeServerId);
  $('#status-pill').textContent = s ? s.status : 'unknown';
  await loadDevices();
  await loadEvents();
  loadMapImage();
}

function bindTabs() {
  document.querySelectorAll('.tab').forEach(t => {
    t.onclick = () => {
      document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
      t.classList.add('active');
      document.querySelectorAll('.tab-pane').forEach(p => p.hidden = true);
      $('#tab-' + t.dataset.tab).hidden = false;
      if (t.dataset.tab === 'chat') loadChat();
    };
  });
  $('#chat-form').onsubmit = async (e) => {
    e.preventDefault();
    const v = $('#chat-input').value.trim(); if (!v) return;
    try { await api(`/api/chat/${activeServerId}`, { method: 'POST', body: { message: v } }); $('#chat-input').value = ''; await loadChat(); }
    catch (err) { alert('Send failed'); }
  };
  $('#refresh-map').onclick = async () => { try { await api(`/api/servers/${activeServerId}/refresh-map`, { method: 'POST' }); loadMapImage(); } catch (_) {} };
}

async function loadDevices() {
  const list = $('#devices-list'); list.textContent = 'Loading…';
  try {
    const r = await api(`/api/devices?server_id=${activeServerId}`);
    list.innerHTML = '';
    if (!r.devices.length) { list.textContent = 'No devices.'; return; }
    for (const d of r.devices) {
      const row = document.createElement('div');
      row.className = 'dev';
      row.innerHTML = `
        <div>
          <div class="name">${escape(d.name)}</div>
          <div class="meta">${d.type} · ${d.entity_id}</div>
        </div>
      `;
      const tail = document.createElement('div');
      if (d.type === 'switch') {
        const t = document.createElement('label');
        t.className = 'toggle';
        t.innerHTML = `<input type="checkbox" ${d.state ? 'checked' : ''}/><span class="track"></span><span class="knob"></span>`;
        t.querySelector('input').onchange = async (e) => {
          try { await api(`/api/devices/${d.id}/toggle`, { method: 'POST', body: { value: e.target.checked } }); }
          catch (_) { e.target.checked = !!d.state; }
        };
        tail.appendChild(t);
      } else {
        const b = document.createElement('span');
        b.className = 'badge ' + (d.state ? 'red' : 'green');
        b.textContent = d.state ? 'TRIGGERED' : 'idle';
        tail.appendChild(b);
      }
      row.style.cssText += 'justify-content:space-between;';
      row.appendChild(tail);
      list.appendChild(row);
    }
  } catch (err) { list.textContent = 'Error: ' + err.message; }
}

async function loadEvents() {
  const list = $('#events-list');
  list.textContent = 'Loading…';
  try {
    const r = await api(`/api/events?server_id=${activeServerId}&limit=30`);
    list.innerHTML = '';
    for (const e of r.events) {
      const d = document.createElement('div'); d.className = 'event';
      d.innerHTML = `<strong>${escape(e.kind)}</strong> <small>${new Date(e.occurred_at*1000).toLocaleString()}</small>`;
      list.appendChild(d);
    }
    if (!r.events.length) list.textContent = 'No events yet.';
  } catch (_) { list.textContent = 'Error.'; }
}

async function loadChat() {
  try {
    const r = await api(`/api/chat/${activeServerId}?limit=50`);
    const box = $('#chat-list'); box.innerHTML = '';
    for (const m of r.messages) {
      const d = document.createElement('div'); d.className = 'msg';
      d.innerHTML = `<span class="author" style="color:${m.color || '#fff'}">${escape(m.name)}:</span> ${escape(m.message)}`;
      box.appendChild(d);
    }
    box.scrollTop = box.scrollHeight;
  } catch (_) { $('#chat-list').textContent = 'Error.'; }
}

function loadMapImage() {
  const url = `${cfg.server.replace(/\/+$/, '')}/api/servers/${activeServerId}/map.jpg`;
  // Map endpoint requires auth; fetch it via XHR with header, then to data URL
  fetch(url, { headers: { 'X-API-Token': cfg.token } })
    .then(r => r.ok ? r.blob() : Promise.reject(r.status))
    .then(b => { $('#map-img').src = URL.createObjectURL(b); })
    .catch(() => { $('#map-img').alt = 'Map not available yet'; });
}

function escape(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }

init();
