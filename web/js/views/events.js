import { api } from '../api.js';
import { h, clear, fmtTime } from '../util.js';

export async function renderEvents(root, ctx) {
  clear(root);
  const top = h('div', { class: 'row', style: { marginBottom: '10px' } }, [
    h('h3', { style: { margin: 0, flex: 1 } }, 'Event timeline'),
    h('select', { id: 'kind' }, [
      h('option', { value: '' }, 'All kinds'),
      ...['cargo_ship_spawn', 'cargo_ship_despawn', 'patrol_helicopter_spawn', 'patrol_helicopter_despawn', 'ch47_spawn', 'crate_spawn', 'server_status', 'fcm_alarm']
        .map(k => h('option', { value: k }, k))
    ]),
  ]);
  root.appendChild(top);
  const tbody = h('tbody', {}, [h('tr', {}, h('td', { colspan: 3 }, 'Loading…'))]);
  root.appendChild(h('table', {}, [
    h('thead', {}, h('tr', {}, [h('th', {}, 'When'), h('th', {}, 'Kind'), h('th', {}, 'Server')])),
    tbody,
  ]));

  async function load() {
    const k = top.querySelector('#kind').value;
    const sid = ctx.state.currentServerId;
    const params = [];
    if (sid) params.push(`server_id=${sid}`);
    if (k) params.push(`kind=${encodeURIComponent(k)}`);
    params.push('limit=200');
    const r = await api.get('/api/events?' + params.join('&'));
    clear(tbody);
    for (const e of r.events) {
      tbody.appendChild(h('tr', {}, [
        h('td', {}, fmtTime(e.occurred_at)),
        h('td', {}, h('span', { class: 'badge' }, e.kind)),
        h('td', {}, '#' + e.server_id),
      ]));
    }
  }
  top.querySelector('#kind').addEventListener('change', load);
  await load();
}
