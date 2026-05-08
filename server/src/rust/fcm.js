'use strict';

/**
 * Per-user FCM listeners for Rust+ pairing notifications.
 * The user runs the standalone CLI (`npx rustbuddy fcm-register`) which
 * obtains FCM credentials. They paste the JSON into RustBuddy. The server
 * then uses @liamcottle/push-receiver to listen for pair messages and
 * automatically register servers and smart devices for the user.
 */

const db = require('../db');
const manager = require('./manager');

let pushReceiver = null;
try {
  pushReceiver = require('@liamcottle/push-receiver');
} catch (_) {
  // optional; pairing UX falls back to manual entry if not installed
}

const listeners = new Map(); // user_id -> { client, stop }

function parsePairBody(notif) {
  // The Rust+ pair notification includes a JSON 'body' field with server/device info.
  // Possible shapes vary; we coerce as needed.
  const data = notif?.notification?.data || notif?.data || {};
  let body = data.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (_) { body = null; }
  }
  return body;
}

async function startListenerForUser(userId) {
  if (!pushReceiver) throw new Error('push_receiver_unavailable');
  if (listeners.has(userId)) return;

  const row = db.prepare('SELECT credentials_json FROM fcm_credentials WHERE user_id = ?').get(userId);
  if (!row) throw new Error('no_credentials');
  let creds;
  try { creds = JSON.parse(row.credentials_json); } catch (e) { throw new Error('bad_credentials'); }

  const client = new pushReceiver.Client(creds);
  client.on('ON_DATA_RECEIVED', (data) => handlePairing(userId, data));

  await client.connect();
  listeners.set(userId, { client });
}

function stopListenerForUser(userId) {
  const l = listeners.get(userId);
  if (!l) return;
  try { l.client.destroy && l.client.destroy(); } catch (_) {}
  listeners.delete(userId);
}

function handlePairing(userId, data) {
  try {
    const body = parsePairBody(data);
    if (!body) return;

    if (body.type === 'server') {
      // pair a server
      registerPairedServer(userId, body);
    } else if (body.type === 'entity') {
      registerPairedEntity(userId, body);
    } else if (body.type === 'alarm') {
      // alarm fired (some clients receive these via FCM directly)
      registerAlarmEvent(userId, body);
    }
  } catch (err) {
    console.error('[fcm] failed to handle data', err);
  }
}

function registerPairedServer(userId, body) {
  const ip = body.ip;
  const port = parseInt(body.port, 10);
  if (!ip || !port) return;
  const playerId = String(body.playerId);
  const playerToken = String(body.playerToken);
  const name = body.name || `${ip}:${port}`;

  const existing = db.prepare('SELECT id FROM servers WHERE user_id = ? AND ip = ? AND port = ?').get(userId, ip, port);
  if (existing) {
    db.prepare('UPDATE servers SET name = ?, player_id = ?, player_token = ?, updated_at = strftime(\'%s\',\'now\') WHERE id = ?')
      .run(name, playerId, playerToken, existing.id);
    manager.removeServer(existing.id);
    const row = db.prepare('SELECT * FROM servers WHERE id = ?').get(existing.id);
    manager.addServer(row);
    return existing.id;
  }
  const info = db.prepare(
    'INSERT INTO servers (user_id, name, ip, port, player_id, player_token) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(userId, name, ip, port, playerId, playerToken);
  const row = db.prepare('SELECT * FROM servers WHERE id = ?').get(info.lastInsertRowid);
  manager.addServer(row);
  return row.id;
}

function registerPairedEntity(userId, body) {
  const ip = body.ip;
  const port = parseInt(body.port, 10);
  if (!ip || !port) return;
  const server = db.prepare('SELECT * FROM servers WHERE user_id = ? AND ip = ? AND port = ?').get(userId, ip, port);
  if (!server) return; // need to pair the server first
  const entityId = String(body.entityId);
  const type = String(body.entityType || body.entityName || 'switch').toLowerCase();
  const name = body.name || `Device ${entityId}`;
  const map = { '1': 'switch', '2': 'alarm', '3': 'storage_monitor', 'switch': 'switch', 'alarm': 'alarm', 'storage_monitor': 'storage_monitor' };
  const t = map[type] || 'switch';
  const existing = db.prepare('SELECT id FROM devices WHERE server_id = ? AND entity_id = ?').get(server.id, entityId);
  if (existing) {
    db.prepare('UPDATE devices SET name = ?, type = ? WHERE id = ?').run(name, t, existing.id);
    return existing.id;
  }
  const info = db.prepare(
    'INSERT INTO devices (server_id, entity_id, type, name) VALUES (?, ?, ?, ?)'
  ).run(server.id, entityId, t, name);
  return info.lastInsertRowid;
}

function registerAlarmEvent(userId, body) {
  const ip = body.ip;
  const port = parseInt(body.port, 10);
  if (!ip || !port) return;
  const server = db.prepare('SELECT id FROM servers WHERE user_id = ? AND ip = ? AND port = ?').get(userId, ip, port);
  if (!server) return;
  db.prepare('INSERT INTO events (server_id, kind, payload_json) VALUES (?, ?, ?)').run(server.id, 'fcm_alarm', JSON.stringify(body));
}

function bootAll() {
  if (!pushReceiver) return;
  const rows = db.prepare('SELECT user_id FROM fcm_credentials').all();
  for (const r of rows) {
    startListenerForUser(r.user_id).catch(err => console.error('[fcm] boot failed for', r.user_id, err.message));
  }
}

module.exports = {
  startListenerForUser,
  stopListenerForUser,
  handlePairing,
  bootAll,
  available: !!pushReceiver,
};
