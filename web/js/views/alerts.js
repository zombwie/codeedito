import { api } from '../api.js';
import { h, clear, fmtTime, toast, modal } from '../util.js';

const KIND_LABELS = {
  alarm: 'Smart Alarm', cargo_ship: 'Cargo Ship', patrol_helicopter: 'Patrol Heli',
  ch47: 'Chinook (CH47)', crate: 'Locked Crate', chat: 'Chat keyword',
  player_online: 'Teammate online', server_offline: 'Server offline',
};

export async function renderAlerts(root, ctx) {
  clear(root);
  const top = h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '14px' } }, [
    h('div', {}, [h('h3', { style: { margin: 0 } }, 'Alerts & automations')]),
    h('button', { class: 'btn primary', onClick: () => alertModal(ctx, load) }, '+ New alert'),
  ]);
  root.appendChild(top);
  const list = h('div', { class: 'grid cards' });
  root.appendChild(list);
  const tabs = h('div', { class: 'card', style: { marginTop: '14px' } }, [h('h3', {}, 'Recent notifications'), h('div', { id: 'noti' }, 'Loading…')]);
  root.appendChild(tabs);

  async function load() {
    clear(list);
    const r = await api.get('/api/alerts');
    if (!r.alerts.length) {
      list.appendChild(h('div', { class: 'empty' }, [h('h3', {}, 'No alerts'), h('p', {}, 'Create one to get push, email or Discord notifications.')]));
    } else {
      for (const a of r.alerts) list.appendChild(alertCard(a, ctx, load));
    }
    const n = await api.get('/api/alerts/notifications');
    const nb = tabs.querySelector('#noti'); clear(nb);
    if (!n.notifications.length) nb.appendChild(h('div', { class: 'muted' }, 'None yet.'));
    else nb.appendChild(h('table', {}, [
      h('thead', {}, h('tr', {}, [h('th', {}, 'When'), h('th', {}, 'Title'), h('th', {}, 'Body'), h('th', {}, 'Channels')])),
      h('tbody', {}, n.notifications.map(x => h('tr', {}, [
        h('td', {}, fmtTime(x.created_at)),
        h('td', {}, x.title),
        h('td', {}, x.body || '—'),
        h('td', {}, x.channels || '—'),
      ]))),
    ]));
  }
  await load();
}

function alertCard(a, ctx, reload) {
  return h('div', { class: 'card' }, [
    h('div', { class: 'row', style: { justifyContent: 'space-between' } }, [
      h('h3', {}, a.name),
      h('label', { class: 'toggle' }, [
        h('input', { type: 'checkbox', checked: a.enabled, onChange: async (e) => {
          await api.patch(`/api/alerts/${a.id}`, { enabled: e.target.checked });
          toast('Updated', 'success');
        } }),
        h('span', { class: 'track' }), h('span', { class: 'knob' }),
      ]),
    ]),
    h('div', { class: 'muted' }, [
      h('span', {}, `Trigger: ${KIND_LABELS[a.kind] || a.kind}`),
      a.cooldown_seconds ? h('span', {}, ` · Cooldown: ${a.cooldown_seconds}s`) : null,
    ]),
    h('div', { class: 'muted', style: { marginTop: '4px' } }, `Channels: ${(a.channels || []).join(', ') || '—'}`),
    a.last_fired_at ? h('div', { class: 'muted' }, `Last fired: ${fmtTime(a.last_fired_at)} (${a.fire_count} total)`) : null,
    h('div', { class: 'row', style: { marginTop: '10px' } }, [
      h('button', { class: 'btn sm', onClick: async () => { await api.post(`/api/alerts/${a.id}/test`, {}); toast('Test sent', 'success'); reload(); } }, 'Test'),
      h('button', { class: 'btn sm danger', onClick: async () => { if (confirm('Delete?')) { await api.delete(`/api/alerts/${a.id}`); reload(); } } }, 'Delete'),
    ])
  ]);
}

function alertModal(ctx, onAdd) {
  const channels = ['push', 'email', 'discord', 'webhook'];
  const content = h('div', {}, [
    fld('Name', 'name', { required: true, placeholder: 'Raid alarm' }),
    h('div', { class: 'field' }, [
      h('label', {}, 'Trigger'),
      h('select', { name: 'kind' }, Object.keys(KIND_LABELS).map(k => h('option', { value: k }, KIND_LABELS[k]))),
    ]),
    h('div', { class: 'field' }, [
      h('label', {}, 'Server'),
      h('select', { name: 'server_id' }, [
        h('option', { value: '' }, 'Any of mine'),
        ...ctx.state.servers.map(s => h('option', { value: s.id }, s.name)),
      ]),
    ]),
    h('div', { class: 'field' }, [
      h('label', {}, 'Notification channels'),
      h('div', {}, channels.map(c => h('label', { style: { marginRight: '14px' } }, [
        h('input', { type: 'checkbox', name: `ch_${c}`, checked: c === 'push' }), ' ', c,
      ]))),
    ]),
    h('div', { class: 'field' }, [
      h('label', {}, 'Cooldown (seconds)'),
      h('input', { name: 'cooldown_seconds', type: 'number', value: 60 }),
    ]),
    h('div', { class: 'field' }, [
      h('label', {}, 'Chat keywords (comma-separated, only for "chat" trigger)'),
      h('input', { name: 'keywords', placeholder: 'raid, online, base' }),
    ]),
  ]);
  modal({
    title: 'New alert', content, confirmText: 'Create',
    onConfirm: async () => {
      const data = {};
      const ch = [];
      for (const c of channels) if (content.querySelector(`input[name=ch_${c}]`).checked) ch.push(c);
      data.channels = ch;
      data.name = content.querySelector('input[name=name]').value;
      data.kind = content.querySelector('select[name=kind]').value;
      const sid = content.querySelector('select[name=server_id]').value;
      if (sid) data.server_id = parseInt(sid, 10);
      data.cooldown_seconds = parseInt(content.querySelector('input[name=cooldown_seconds]').value, 10) || 60;
      const kws = content.querySelector('input[name=keywords]').value.split(',').map(s => s.trim()).filter(Boolean);
      data.conditions = kws.length ? { keywords: kws } : {};
      try {
        await api.post('/api/alerts', data);
        toast('Alert created', 'success');
        onAdd();
      } catch (err) { toast('Failed', 'error'); throw err; }
    }
  });
}
function fld(label, name, attrs = {}) {
  return h('div', { class: 'field' }, [h('label', {}, label), h('input', Object.assign({ name }, attrs))]);
}
