async function load() {
  const r = await chrome.storage.sync.get(['server', 'token', 'interval']);
  document.getElementById('server').value = r.server || '';
  document.getElementById('token').value = r.token || '';
  document.getElementById('interval').value = r.interval || 60;
}
async function save() {
  const server = document.getElementById('server').value.trim();
  const token = document.getElementById('token').value.trim();
  const interval = Math.max(15, Math.min(3600, parseInt(document.getElementById('interval').value, 10) || 60));
  await chrome.storage.sync.set({ server, token, interval });
  setStatus('Saved.');
  chrome.runtime.sendMessage({ type: 'reschedule' });
}
async function test() {
  setStatus('Testing…');
  const server = document.getElementById('server').value.trim().replace(/\/+$/, '');
  const token = document.getElementById('token').value.trim();
  try {
    const res = await fetch(server + '/api/auth/me', { headers: { 'X-API-Token': token } });
    if (res.ok) { setStatus('OK — connection works.'); return; }
    setStatus('Failed: HTTP ' + res.status);
  } catch (err) {
    setStatus('Failed: ' + err.message);
  }
}
function setStatus(s) { document.getElementById('status').textContent = s; }

document.getElementById('save').onclick = save;
document.getElementById('test').onclick = test;
load();
