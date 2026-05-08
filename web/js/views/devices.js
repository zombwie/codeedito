import { api } from '../api.js';
import { h, clear, fmtTime, toast, modal } from '../util.js';

export async function renderDevices(root, ctx) {
  clear(root);
  const sid = ctx.state.currentServerId;
  if (!sid) {
    root.appendChild(h('div', { class: 'empty' }, [h('h3', {}, 'No server selected')]));
    return;
  }
  const top = h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '14px' } }, [
    h('div', {}, [h('h3', { style: { margin: 0 } }, 'Smart devices'), h('div', { class: 'muted' }, 'Switches, alarms, storage monitors paired with this server.')]),
    h('div', { class: 'row' }, [
      h('button', { class: 'btn sm', onClick: async () => { await refreshAll(); load(); } }, 'Refresh all'),
      h('button', { class: 'btn primary', onClick: () => addDeviceModal(ctx, load) }, '+ Add device'),
    ]),
  ]);
  root.appendChild(top);
  const tbody = h('tbody', {}, [h('tr', {}, h('td', { colspan: 6 }, 'Loading…'))]);
  const table = h('table', {}, [
    h('thead', {}, h('tr', {}, [
      h('th', {}, 'Name'), h('th', {}, 'Type'), h('th', {}, 'Entity ID'),
      h('th', {}, 'State'), h('th', {}, 'Last change'), h('th', {}, ''),
    ])),
    tbody,
  ]);
  root.appendChild(table);

  async function load() {
    const r = await api.get(`/api/devices?server_id=${sid}`);
    clear(tbody);
    if (!r.devices.length) {
      tbody.appendChild(h('tr', {}, h('td', { colspan: 6 }, h('div', { class: 'muted' }, 'No devices yet.'))));
      return;
    }
    for (const d of r.devices) tbody.appendChild(renderRow(d));
  }
  await load();

  async function refreshAll() {
    toast('Refreshing all devices…');
    const r = await api.get(`/api/devices?server_id=${sid}`);
    await Promise.allSettled(r.devices.map(d => api.post(`/api/devices/${d.id}/refresh`)));
    toast('Done', 'success');
  }

  function renderRow(d) {
    const tr = h('tr', {});
    tr.appendChild(h('td', {}, d.name));
    tr.appendChild(h('td', {}, h('span', { class: 'badge ' + (d.type === 'alarm' ? 'red' : d.type === 'storage_monitor' ? 'yellow' : 'blue') }, d.type)));
    tr.appendChild(h('td', {}, h('code', {}, d.entity_id)));
    if (d.type === 'switch') {
      const tog = h('label', { class: 'toggle' }, [
        h('input', { type: 'checkbox', checked: !!d.state, onChange: async (e) => {
          try {
            await api.post(`/api/devices/${d.id}/toggle`, { value: e.target.checked });
            toast('Toggled', 'success');
          } catch (err) { toast('Toggle failed', 'error'); e.target.checked = !!d.state; }
        } }),
        h('span', { class: 'track' }), h('span', { class: 'knob' }),
      ]);
      tr.appendChild(h('td', {}, tog));
    } else if (d.type === 'storage_monitor') {
      tr.appendChild(h('td', {}, [
        h('span', { class: 'badge yellow' }, `${(d.contents || []).length} types`),
        h('div', { class: 'muted' }, d.capacity ? `${d.capacity} slots` : ''),
      ]));
    } else {
      tr.appendChild(h('td', {}, h('span', { class: 'badge ' + (d.state ? 'red' : '') }, d.state ? 'TRIGGERED' : 'idle')));
    }
    tr.appendChild(h('td', {}, fmtTime(d.last_changed_at)));
    tr.appendChild(h('td', {}, h('div', { class: 'row' }, [
      h('button', { class: 'btn sm', onClick: async () => { await api.post(`/api/devices/${d.id}/refresh`); load(); } }, 'Refresh'),
      h('button', { class: 'btn sm danger', onClick: async () => {
        if (!confirm(`Remove ${d.name}?`)) return;
        await api.delete(`/api/devices/${d.id}`); load();
      } }, 'Remove'),
    ])));
    return tr;
  }
}

function addDeviceModal(ctx, onAdd) {
  const content = h('div', {}, [
    h('p', { class: 'muted' }, 'Pair a smart device by holding USE on it in-game and choosing "Pair with Rust+", then paste the entity ID below. The FCM listener can register devices automatically.'),
    fld('Name', 'name', { required: true }),
    h('div', { class: 'field' }, [
      h('label', {}, 'Type'),
      h('select', { name: 'type' }, [
        h('option', { value: 'switch' }, 'Smart Switch'),
        h('option', { value: 'alarm' }, 'Smart Alarm'),
        h('option', { value: 'storage_monitor' }, 'Storage Monitor'),
      ]),
    ]),
    fld('Entity ID', 'entity_id', { required: true, placeholder: '1234567' }),
    fld('Group (optional)', 'group_name'),
  ]);
  modal({
    title: 'Add device', content,
    onConfirm: async () => {
      const data = { server_id: ctx.state.currentServerId };
      content.querySelectorAll('input[name],select[name]').forEach(i => { if (i.value) data[i.name] = i.value; });
      try {
        await api.post('/api/devices', data);
        toast('Device added', 'success');
        onAdd();
      } catch (err) { toast('Failed: ' + (err.body?.error || err.message), 'error'); throw err; }
    }
  });
}
function fld(label, name, attrs = {}) {
  return h('div', { class: 'field' }, [
    h('label', {}, label),
    h('input', Object.assign({ name }, attrs)),
  ]);
}
