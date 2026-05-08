import { h, clear, fmtTime } from '../util.js';
import { api } from '../api.js';

export async function renderDashboard(root, ctx) {
  clear(root);
  root.appendChild(h('div', { class: 'kpis' }, [
    kpi('Servers', ctx.state.servers.length),
    kpi('Online', ctx.state.servers.filter(s => s.status === 'connected').length),
    kpi('Plan', ctx.state.user.plan || 'free'),
    kpi('Account', ctx.state.user.email_verified ? 'Verified' : 'Unverified'),
  ]));

  const grid = h('div', { class: 'grid', style: { gridTemplateColumns: '2fr 1fr', marginTop: '14px' } });
  const left = h('div', { class: 'card' }, [h('h3', {}, 'Your servers'), h('div', { id: 'srv-list', class: 'muted' }, 'Loading…')]);
  const right = h('div', { class: 'card' }, [h('h3', {}, 'Recent events'), h('div', { id: 'evt-list', class: 'muted' }, 'Loading…')]);
  grid.appendChild(left); grid.appendChild(right);
  root.appendChild(grid);

  // Welcome / pair card if user has 0 servers
  if (ctx.state.servers.length === 0) {
    const empty = h('div', { class: 'empty', style: { marginTop: '14px' } }, [
      h('h3', {}, 'Pair your first Rust server'),
      h('p', {}, 'Open Rust → Esc → Rust+ → Pair Server, or use the FCM listener (recommended).'),
      h('a', { class: 'btn primary', href: '#/servers' }, 'Pair a server'),
    ]);
    root.appendChild(empty);
  }

  // server list
  const list = ctx.state.servers.length ? h('table', {}, [
    h('thead', {}, h('tr', {}, [h('th', {}, 'Name'), h('th', {}, 'Address'), h('th', {}, 'Status'), h('th', {}, 'Last seen')])),
    h('tbody', {}, ctx.state.servers.map(s => h('tr', {}, [
      h('td', {}, s.name),
      h('td', {}, `${s.ip}:${s.port}`),
      h('td', {}, h('span', { class: 'badge ' + (s.status === 'connected' ? 'green' : s.status === 'error' ? 'red' : '') }, s.status || 'idle')),
      h('td', {}, fmtTime(s.last_connected_at)),
    ])))
  ]) : h('div', { class: 'muted' }, 'No servers yet.');
  clear(left.querySelector('#srv-list')); left.querySelector('#srv-list').appendChild(list);

  // recent events
  try {
    const r = await api.get('/api/events?limit=20');
    const evts = r.events || [];
    const evtBox = right.querySelector('#evt-list');
    clear(evtBox);
    if (!evts.length) evtBox.appendChild(h('div', {}, 'No events yet.'));
    else {
      const ul = h('div', {});
      for (const e of evts) {
        ul.appendChild(h('div', { style: { padding: '6px 0', borderBottom: '1px solid var(--line)' } }, [
          h('div', { style: { fontWeight: '600' } }, e.kind),
          h('small', { class: 'muted' }, fmtTime(e.occurred_at)),
        ]));
      }
      evtBox.appendChild(ul);
    }
  } catch (_) {
    right.querySelector('#evt-list').textContent = 'Failed to load.';
  }
}

function kpi(label, value) {
  return h('div', { class: 'kpi' }, [
    h('small', {}, label),
    h('b', {}, String(value)),
  ]);
}
