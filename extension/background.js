// Background service worker — polls notifications and pops desktop notifications.

const ALARM = 'rustbuddy-poll';

async function getCfg() {
  return chrome.storage.sync.get(['server', 'token', 'interval', 'lastSeen']);
}

async function schedule() {
  const cfg = await getCfg();
  const period = Math.max(0.5, (cfg.interval || 60) / 60);
  await chrome.alarms.clear(ALARM);
  if (cfg.server && cfg.token) {
    chrome.alarms.create(ALARM, { periodInMinutes: period });
  }
}

async function poll() {
  const cfg = await getCfg();
  if (!cfg.server || !cfg.token) return;
  const since = cfg.lastSeen || 0;
  try {
    const res = await fetch(cfg.server.replace(/\/+$/, '') + '/api/alerts/notifications', {
      headers: { 'X-API-Token': cfg.token }
    });
    if (!res.ok) return;
    const data = await res.json();
    const list = data.notifications || [];
    let max = since;
    for (const n of list) {
      if (n.created_at > since) {
        chrome.notifications.create(`rb_${n.id}`, {
          type: 'basic',
          title: n.title || 'RustBuddy',
          message: n.body || '',
          iconUrl: 'icons/icon-128.png',
          priority: 2,
        });
      }
      if (n.created_at > max) max = n.created_at;
    }
    if (max > since) await chrome.storage.sync.set({ lastSeen: max });
  } catch (_) { /* network */ }
}

chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.alarms.onAlarm.addListener((a) => { if (a.name === ALARM) poll(); });
chrome.runtime.onMessage.addListener((msg) => { if (msg && msg.type === 'reschedule') schedule(); });

chrome.notifications.onClicked.addListener(async (id) => {
  const cfg = await getCfg();
  if (cfg.server) chrome.tabs.create({ url: cfg.server.replace(/\/+$/, '') + '/app/' });
  chrome.notifications.clear(id);
});
