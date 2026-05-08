'use strict';

const { WebSocketServer } = require('ws');
const url = require('url');
const auth = require('./auth');
const manager = require('./rust/manager');

let wss = null;
const userConnections = new Map(); // userId -> Set<WebSocket>

function attach(server) {
  wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const u = url.parse(req.url, true);
    if (u.pathname !== '/ws') {
      socket.destroy();
      return;
    }
    const token = u.query.token || extractCookie(req.headers.cookie, 'rb_token');
    const ctx = auth.verifySessionToken(token);
    if (!ctx) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => onConnect(ws, ctx.user));
  });

  manager.on('event', (evt) => {
    if (!evt || evt.userId == null) return;
    sendToUser(evt.userId, { type: 'event', data: evt });
  });
  manager.on('alert', (a) => {
    sendToUser(a.userId, { type: 'alert', data: a });
  });
}

function onConnect(ws, user) {
  const set = userConnections.get(user.id) || new Set();
  set.add(ws);
  userConnections.set(user.id, set);

  ws.on('close', () => {
    set.delete(ws);
    if (set.size === 0) userConnections.delete(user.id);
  });
  ws.on('error', () => {});
  ws.send(JSON.stringify({ type: 'hello', user: { id: user.id, email: user.email } }));

  ws.on('message', (raw) => {
    let msg = null;
    try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
    if (msg && msg.type === 'ping') ws.send(JSON.stringify({ type: 'pong', t: Date.now() }));
  });
}

function sendToUser(userId, payload) {
  const set = userConnections.get(userId);
  if (!set || set.size === 0) return;
  const msg = JSON.stringify(payload);
  for (const ws of set) {
    if (ws.readyState === 1) {
      try { ws.send(msg); } catch (_) {}
    }
  }
}

function extractCookie(header, name) {
  if (!header) return null;
  const parts = header.split(/;\s*/);
  for (const p of parts) {
    const idx = p.indexOf('=');
    if (idx === -1) continue;
    const k = p.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(p.slice(idx + 1));
  }
  return null;
}

module.exports = { attach, sendToUser };
