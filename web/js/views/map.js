import { api } from '../api.js';
import { h, clear, toast } from '../util.js';

const TYPE_NAMES = {
  1: 'Player', 2: 'Explosion', 3: 'Vendor', 4: 'CH47', 5: 'Cargo Ship',
  6: 'Crate', 7: 'Radius', 8: 'Patrol Heli',
};
const TYPE_COLORS = {
  1: '#38bdf8', 2: '#f43f5e', 3: '#facc15', 4: '#a78bfa', 5: '#4ade80',
  6: '#fb923c', 7: '#94a3b8', 8: '#ef4444',
};

export async function renderMap(root, ctx) {
  clear(root);
  if (!ctx.state.currentServerId) {
    root.appendChild(h('div', { class: 'empty' }, [h('h3', {}, 'No server selected'), h('p', {}, 'Pick or pair a server first.')]));
    return;
  }
  const sid = ctx.state.currentServerId;
  const wrap = h('div', { class: 'map-wrap' });
  const canvas = h('canvas', {});
  wrap.appendChild(canvas);

  const legend = h('div', { class: 'legend' }, Object.keys(TYPE_NAMES).map(t =>
    h('div', { class: 'item' }, [
      h('span', { class: 'swatch', style: { background: TYPE_COLORS[t] } }),
      h('span', {}, TYPE_NAMES[t]),
    ])
  ));
  wrap.appendChild(legend);
  root.appendChild(h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '10px' } }, [
    h('div', { class: 'muted' }, 'Live map (auto-refresh every 15s)'),
    h('button', { class: 'btn sm', onClick: async () => { try { await api.post(`/api/servers/${sid}/refresh-map`); toast('Refreshed','success'); load(); } catch (_) {} } }, 'Refresh map'),
  ]));
  root.appendChild(wrap);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  let serverInfo = null;

  async function load() {
    try {
      const meta = await api.get(`/api/servers/${sid}`);
      serverInfo = meta.server;
      img.src = `/api/servers/${sid}/map.jpg?t=${Date.now()}`;
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
      await draw();
    } catch (_) {
      // map not yet available
      const ctx2 = canvas.getContext('2d');
      canvas.width = 1024; canvas.height = 1024;
      ctx2.fillStyle = '#16161a'; ctx2.fillRect(0, 0, canvas.width, canvas.height);
      ctx2.fillStyle = '#9a9aa3'; ctx2.font = '20px system-ui'; ctx2.textAlign = 'center';
      ctx2.fillText('Map not yet available — try refreshing once the server is connected', canvas.width / 2, canvas.height / 2);
    }
  }

  async function draw() {
    const ctx2 = canvas.getContext('2d');
    canvas.width = img.width;
    canvas.height = img.height;
    ctx2.drawImage(img, 0, 0);
    try {
      const r = await api.get(`/api/servers/${sid}/markers`);
      const markers = r.markers || [];
      const size = serverInfo?.map_size || canvas.width;
      const margin = serverInfo?.map_oceanmargin || 0;
      for (const m of markers) {
        const t = m.type;
        const px = (m.x ?? 0);
        const py = (m.y ?? 0);
        // Rust map coords: 0..size, but image includes ocean margin
        const cx = ((px + margin) / (size + margin * 2)) * canvas.width;
        const cy = canvas.height - ((py + margin) / (size + margin * 2)) * canvas.height;
        ctx2.beginPath();
        ctx2.fillStyle = TYPE_COLORS[t] || '#fff';
        const rad = (t === 1) ? 6 : (t === 5 || t === 8 ? 9 : 7);
        ctx2.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.lineWidth = 2;
        ctx2.strokeStyle = 'rgba(0,0,0,.5)';
        ctx2.stroke();
        if (m.name) {
          ctx2.fillStyle = '#fff';
          ctx2.font = '12px system-ui';
          ctx2.fillText(m.name, cx + 8, cy + 4);
        }
      }
    } catch (_) {}
  }

  await load();
  const interval = setInterval(load, 15000);
  // Cleanup on hash change
  const off = ctx.on(({ type }) => { if (type === 'serverChanged') { clearInterval(interval); off(); } });
  window.addEventListener('hashchange', () => clearInterval(interval), { once: true });
}
