import { api, openWebSocket } from './api.js';
import { h, clear, toast } from './util.js';
import { renderAuth } from './views/auth.js';
import { renderDashboard } from './views/dashboard.js';
import { renderServers } from './views/servers.js';
import { renderMap } from './views/map.js';
import { renderDevices } from './views/devices.js';
import { renderAlerts } from './views/alerts.js';
import { renderChat } from './views/chat.js';
import { renderEvents } from './views/events.js';
import { renderSettings } from './views/settings.js';

export const state = {
  user: null,
  servers: [],
  currentServerId: null,
  ws: null,
  listeners: new Set(),
};

export function on(fn) { state.listeners.add(fn); return () => state.listeners.delete(fn); }
export function emit(evt) { for (const fn of state.listeners) try { fn(evt); } catch (_) {} }

const ROUTES = [
  { path: 'dashboard', label: 'Dashboard', icon: '⌂', render: renderDashboard },
  { path: 'servers',   label: 'Servers',   icon: '⌧', render: renderServers },
  { path: 'map',       label: 'Map',       icon: '◉', render: renderMap },
  { path: 'devices',   label: 'Devices',   icon: '⚡', render: renderDevices },
  { path: 'alerts',    label: 'Alerts',    icon: '◈', render: renderAlerts },
  { path: 'chat',      label: 'Team Chat', icon: '✎', render: renderChat },
  { path: 'events',    label: 'Events',    icon: '☷', render: renderEvents },
  { path: 'settings',  label: 'Settings',  icon: '⚙', render: renderSettings },
];

async function bootstrap() {
  try {
    const me = await api.get('/api/auth/me');
    state.user = me.user;
  } catch (_) {
    state.user = null;
  }
  if (!state.user) return mountAuth();
  await loadServers();
  mountApp();
  connectWS();
  registerServiceWorker();
}

async function loadServers() {
  try {
    const r = await api.get('/api/servers');
    state.servers = r.servers || [];
    if (!state.currentServerId && state.servers.length) state.currentServerId = state.servers[0].id;
  } catch (err) {
    console.warn('failed to load servers', err);
  }
}

function mountAuth() {
  const root = document.getElementById('app-root');
  clear(root);
  renderAuth(root, async () => {
    const me = await api.get('/api/auth/me');
    state.user = me.user;
    await loadServers();
    mountApp();
    connectWS();
  });
}

function mountApp() {
  const root = document.getElementById('app-root');
  clear(root);
  const main = h('div', { class: 'main' }, []);
  const sidebar = renderSidebar();
  root.appendChild(h('div', { class: 'app-shell' }, [sidebar, main]));

  const renderRoute = () => {
    const hash = (location.hash || '#/dashboard').slice(2);
    const path = hash.split('?')[0] || 'dashboard';
    const route = ROUTES.find(r => r.path === path) || ROUTES[0];
    clear(main);
    main.appendChild(renderTopbar(route));
    const view = h('section', { class: 'view', id: 'view-root' });
    main.appendChild(view);
    route.render(view, { state, refresh: () => renderRoute(), api, on, emit });
    document.title = `RustBuddy · ${route.label}`;
    document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('active', a.dataset.route === route.path));
  };
  window.addEventListener('hashchange', renderRoute);
  renderRoute();
}

function renderSidebar() {
  const nav = h('nav', { class: 'nav' }, ROUTES.map(r =>
    h('a', { href: `#/${r.path}`, 'data-route': r.path }, [
      h('span', { class: 'icon' }, r.icon),
      h('span', {}, r.label),
    ])
  ));
  const u = state.user;
  const initial = (u.display_name || u.email || '?').charAt(0).toUpperCase();
  const userCard = h('div', { class: 'user-card' }, [
    h('div', { class: 'avatar' }, initial),
    h('div', { style: { flex: '1', minWidth: 0 } }, [
      h('div', { style: { fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, u.display_name || u.email),
      h('small', {}, `Plan: ${u.plan || 'free'}`),
    ]),
    h('button', { class: 'btn ghost sm', title: 'Logout', onClick: logout }, '↪'),
  ]);
  return h('aside', { class: 'sidebar' }, [
    h('div', { class: 'brand' }, [
      h('div', { class: 'logo-mark' }, h('span', {}, 'R')),
      h('h1', {}, 'RustBuddy'),
    ]),
    nav,
    userCard,
  ]);
}

function renderTopbar(route) {
  const server = state.servers.find(s => s.id === state.currentServerId);
  const status = server ? server.status : 'no-server';
  const pillCls = status === 'connected' ? 'ok' : (status === 'error' ? 'err' : '');
  const select = h('select', {
    onChange: (e) => { state.currentServerId = parseInt(e.target.value, 10) || null; emit({ type: 'serverChanged' }); window.dispatchEvent(new HashChangeEvent('hashchange')); },
  }, [
    h('option', { value: '' }, '— Pick server —'),
    ...state.servers.map(s => h('option', { value: s.id, selected: s.id === state.currentServerId }, `${s.name} (${s.ip}:${s.port})`)),
  ]);
  return h('div', { class: 'topbar' }, [
    h('h2', {}, route.label),
    h('div', { class: 'spacer' }),
    state.servers.length ? select : null,
    h('span', { class: `connection-pill ${pillCls}` }, [
      h('span', { class: 'dot' }),
      h('span', {}, server ? status : 'not paired'),
    ]),
  ]);
}

function connectWS() {
  if (state.ws) state.ws.close();
  state.ws = openWebSocket((msg) => {
    if (msg.type === 'event') emit({ type: 'wsEvent', event: msg.data });
    else if (msg.type === 'alert') {
      toast(`${msg.data.title}: ${msg.data.body || ''}`, 'success');
      emit({ type: 'wsAlert', alert: msg.data });
    } else if (msg.type === 'hello') {
      // ok
    }
  });
}

async function logout() {
  try { await api.post('/api/auth/logout', {}); } catch (_) {}
  state.user = null;
  if (state.ws) state.ws.close();
  state.ws = null;
  location.hash = '';
  mountAuth();
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
}

bootstrap();
