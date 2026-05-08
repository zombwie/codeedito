import { api } from '../api.js';
import { h, clear, fmtTime, escapeHtml, toast } from '../util.js';

export async function renderChat(root, ctx) {
  clear(root);
  const sid = ctx.state.currentServerId;
  if (!sid) { root.appendChild(h('div', { class: 'empty' }, h('h3', {}, 'Pick a server first'))); return; }
  const wrap = h('div', { class: 'chat' });
  const list = h('div', { class: 'messages' });
  const form = h('form', { onSubmit: async (e) => {
    e.preventDefault();
    const i = e.target.querySelector('input');
    const v = i.value.trim();
    if (!v) return;
    try { await api.post(`/api/chat/${sid}`, { message: v }); i.value = ''; await load(); }
    catch (err) { toast('Send failed: ' + (err.body?.error || err.message), 'error'); }
  } }, [
    h('input', { placeholder: 'Type a message…', maxlength: 280 }),
    h('button', { class: 'btn primary', type: 'submit' }, 'Send'),
  ]);
  wrap.appendChild(list);
  wrap.appendChild(form);
  root.appendChild(wrap);

  async function load() {
    const r = await api.get(`/api/chat/${sid}?limit=200`);
    clear(list);
    for (const m of r.messages) {
      const row = h('div', { class: 'msg' }, [
        h('span', { class: 'author', style: { color: m.color || '#fff' } }, m.name + ': '),
        document.createTextNode(m.message),
        h('span', { class: 'muted', style: { marginLeft: '6px', fontSize: '11px' } }, fmtTime(m.occurred_at)),
      ]);
      list.appendChild(row);
    }
    list.scrollTop = list.scrollHeight;
  }
  await load();

  const off = ctx.on(({ type, event }) => {
    if (type === 'wsEvent' && event && event.kind === 'chat' && event.serverId === sid) {
      list.appendChild(h('div', { class: 'msg' }, [
        h('span', { class: 'author', style: { color: event.color || '#fff' } }, event.name + ': '),
        document.createTextNode(event.message),
        h('span', { class: 'muted', style: { marginLeft: '6px', fontSize: '11px' } }, 'now'),
      ]));
      list.scrollTop = list.scrollHeight;
    }
  });
  window.addEventListener('hashchange', () => off(), { once: true });
}
