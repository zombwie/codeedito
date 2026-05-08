// Tiny DOM/HTML helpers (no framework)
export function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c == null || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }

export function fmtTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts * 1000);
  const diff = (Date.now() / 1000) - ts;
  if (diff < 60) return `${Math.floor(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
  return d.toLocaleString();
}

export function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

export function toast(msg, type = 'info') {
  let host = document.querySelector('.toasts');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    document.body.appendChild(host);
  }
  const el = h('div', { class: `toast ${type}` }, msg);
  host.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(10px)'; }, 3000);
  setTimeout(() => el.remove(), 3500);
}

export function modal(opts) {
  const back = h('div', { class: 'modal-back' });
  const close = () => back.remove();
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  const m = h('div', { class: 'modal' }, [
    h('h3', {}, opts.title || ''),
    opts.content || '',
    h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '14px', gap: '8px' } }, [
      h('button', { class: 'btn', onClick: close }, opts.cancelText || 'Cancel'),
      h('button', { class: 'btn primary', onClick: async () => {
        if (opts.onConfirm) {
          const r = opts.onConfirm();
          if (r && r.then) await r;
        }
        close();
      }}, opts.confirmText || 'Save'),
    ]),
  ]);
  back.appendChild(m);
  document.body.appendChild(back);
  return { close };
}
