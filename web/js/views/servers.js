import { api } from '../api.js';
import { h, clear, fmtTime, toast, modal } from '../util.js';

export async function renderServers(root, ctx) {
  clear(root);
  const top = h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '14px' } }, [
    h('div', {}, [h('h3', { style: { margin: 0 } }, 'Servers'), h('div', { class: 'muted' }, 'Pair Rust+ servers to control devices and receive alerts.')]),
    h('button', { class: 'btn primary', onClick: () => pairModal(ctx) }, '+ Pair server'),
  ]);
  root.appendChild(top);

  const list = h('div', { class: 'grid cards' });
  if (ctx.state.servers.length === 0) {
    root.appendChild(h('div', { class: 'empty' }, [
      h('h3', {}, 'No servers paired'),
      h('p', {}, 'Use the in-game Rust+ pairing menu, then click "Pair server" and paste the values.'),
    ]));
  } else {
    for (const s of ctx.state.servers) list.appendChild(serverCard(s, ctx));
    root.appendChild(list);
  }
}

function serverCard(s, ctx) {
  const card = h('div', { class: 'card' });
  card.appendChild(h('div', { class: 'row', style: { justifyContent: 'space-between' } }, [
    h('h3', {}, s.name),
    h('span', { class: 'badge ' + (s.status === 'connected' ? 'green' : s.status === 'error' ? 'red' : '') }, s.status || 'idle'),
  ]));
  card.appendChild(h('div', { class: 'muted' }, `${s.ip}:${s.port}`));
  card.appendChild(h('div', { class: 'muted', style: { marginTop: '4px' } }, `Last connected: ${fmtTime(s.last_connected_at)}`));
  card.appendChild(h('div', { class: 'row', style: { marginTop: '12px', gap: '6px' } }, [
    h('button', { class: 'btn sm', onClick: async () => { await api.post(`/api/servers/${s.id}/reconnect`); toast('Reconnect requested'); ctx.refresh(); } }, 'Reconnect'),
    h('button', { class: 'btn sm', onClick: async () => { try { await api.post(`/api/servers/${s.id}/refresh-map`); toast('Map refreshed', 'success'); } catch (e) { toast('Map refresh failed', 'error'); } } }, 'Refresh map'),
    h('button', { class: 'btn sm', onClick: () => editServer(s, ctx) }, 'Edit'),
    h('button', { class: 'btn sm danger', onClick: async () => {
      if (!confirm(`Remove ${s.name}?`)) return;
      await api.delete(`/api/servers/${s.id}`);
      toast('Removed');
      const r = await api.get('/api/servers'); ctx.state.servers = r.servers || [];
      if (ctx.state.currentServerId === s.id) ctx.state.currentServerId = ctx.state.servers[0]?.id || null;
      ctx.refresh();
    } }, 'Remove'),
  ]));
  return card;
}

function pairModal(ctx) {
  const content = h('div', {}, [
    h('p', { class: 'muted' }, 'Run our FCM helper or open in-game and pair manually. Paste the values below.'),
    field('Server name', 'name', { required: true, placeholder: 'My Rust Server' }),
    h('div', { class: 'row' }, [
      h('div', { style: { flex: '2' } }, field('IP/Host', 'ip', { required: true, placeholder: '203.0.113.10' })),
      h('div', { style: { flex: '1' } }, field('Port', 'port', { required: true, placeholder: '28017', type: 'number' })),
    ]),
    field('Player ID (Steam)', 'player_id', { required: true, placeholder: '76561197960287930' }),
    field('Player Token', 'player_token', { required: true, placeholder: '1234567890' }),
    h('label', { style: { display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' } }, [
      h('input', { type: 'checkbox', name: 'use_facepunch_proxy' }), ' Use Facepunch proxy (companion app fallback)'
    ]),
  ]);
  modal({
    title: 'Pair Rust+ server',
    content,
    confirmText: 'Pair',
    onConfirm: async () => {
      const data = {};
      content.querySelectorAll('input[name]').forEach(i => {
        if (i.type === 'checkbox') data[i.name] = i.checked;
        else if (i.value) data[i.name] = i.type === 'number' ? Number(i.value) : i.value;
      });
      try {
        await api.post('/api/servers', data);
        toast('Server paired!', 'success');
        const r = await api.get('/api/servers');
        ctx.state.servers = r.servers || [];
        if (!ctx.state.currentServerId && ctx.state.servers.length) ctx.state.currentServerId = ctx.state.servers[0].id;
        ctx.refresh();
      } catch (err) {
        toast('Pair failed: ' + (err.body?.error || err.message), 'error');
        throw err;
      }
    }
  });
}

function editServer(s, ctx) {
  const content = h('div', {}, [
    field('Name', 'name', { value: s.name }),
    h('label', { style: { display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' } }, [
      h('input', { type: 'checkbox', name: 'enabled', checked: !!s.enabled }), ' Enabled'
    ]),
  ]);
  modal({
    title: `Edit ${s.name}`, content,
    onConfirm: async () => {
      const name = content.querySelector('input[name=name]').value;
      const enabled = content.querySelector('input[name=enabled]').checked;
      await api.patch(`/api/servers/${s.id}`, { name, enabled });
      const r = await api.get('/api/servers');
      ctx.state.servers = r.servers || [];
      ctx.refresh();
    },
  });
}

function field(label, name, attrs = {}) {
  return h('div', { class: 'field' }, [
    h('label', {}, label),
    h('input', Object.assign({ name }, attrs)),
  ]);
}
