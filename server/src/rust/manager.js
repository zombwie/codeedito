'use strict';

const EventEmitter = require('events');
const RustClient = require('./client');
const db = require('../db');
const config = require('../config');

const MARKER_TYPE = {
  Player: 1,
  Explosion: 2,
  VendingMachine: 3,
  CH47: 4,
  CargoShip: 5,
  Crate: 6,
  GenericRadius: 7,
  PatrolHelicopter: 8,
};

const MARKER_NAMES = {
  1: 'player',
  2: 'explosion',
  3: 'vending_machine',
  4: 'ch47',
  5: 'cargo_ship',
  6: 'crate',
  7: 'generic_radius',
  8: 'patrol_helicopter',
};

/**
 * RustManager owns all live Rust+ connections across all users/servers.
 * It boots clients on startup, mediates control commands from HTTP,
 * persists state changes (entity updates, chat, events), and emits
 * events that the WebSocket layer pushes to subscribed dashboards.
 */
class RustManager extends EventEmitter {
  constructor() {
    super();
    this.clients = new Map(); // serverId -> RustClient
    this.mapPollers = new Map();
    this.knownMarkers = new Map(); // serverId -> Map<markerId, prev>
  }

  start() {
    const rows = db.prepare("SELECT * FROM servers WHERE enabled = 1").all();
    for (const row of rows) this.addServer(row);
  }

  stop() {
    for (const c of this.clients.values()) c.stop();
    for (const t of this.mapPollers.values()) clearInterval(t);
    this.clients.clear();
    this.mapPollers.clear();
  }

  getClient(serverId) {
    return this.clients.get(serverId);
  }

  removeServer(serverId) {
    const c = this.clients.get(serverId);
    if (c) c.stop();
    this.clients.delete(serverId);
    const t = this.mapPollers.get(serverId);
    if (t) clearInterval(t);
    this.mapPollers.delete(serverId);
    this.knownMarkers.delete(serverId);
  }

  addServer(row) {
    if (this.clients.has(row.id)) return this.clients.get(row.id);
    const c = new RustClient({
      id: row.id,
      ip: row.ip,
      port: row.port,
      playerId: row.player_id,
      playerToken: row.player_token,
      useFacepunchProxy: !!row.use_facepunch_proxy,
    });
    this._wire(c, row);
    this.clients.set(row.id, c);
    c.start();
    this._startMapPolling(row.id);
    return c;
  }

  _wire(client, row) {
    const serverId = row.id;
    const userId = row.user_id;

    client.on('status', (s) => {
      const status = s.state || 'disconnected';
      const detail = s.error || null;
      const now = Math.floor(Date.now() / 1000);
      db.prepare(
        `UPDATE servers SET status = ?, status_detail = ?, last_connected_at = CASE WHEN ?='connected' THEN ? ELSE last_connected_at END, updated_at = ? WHERE id = ?`
      ).run(status, detail, status, now, now, serverId);
      this.emit('event', { kind: 'server_status', userId, serverId, status, detail });
    });

    client.on('entityChanged', async ({ entityId, payload }) => {
      const value = payload && payload.value ? 1 : 0;
      const dev = db.prepare('SELECT * FROM devices WHERE server_id = ? AND entity_id = ?').get(serverId, String(entityId));
      if (dev) {
        db.prepare('UPDATE devices SET state = ?, last_changed_at = strftime(\'%s\',\'now\') WHERE id = ?').run(value, dev.id);
        this.emit('event', {
          kind: 'entity_changed',
          userId, serverId,
          deviceId: dev.id,
          entityId: String(entityId),
          deviceType: dev.type,
          deviceName: dev.name,
          value: !!value,
        });
        if (dev.type === 'alarm' && value === 1) {
          this._fireAlertsFor(userId, serverId, dev, 'alarm');
        }
      }
    });

    client.on('teamMessage', (m) => {
      try {
        const msg = m && m.message ? m.message : m;
        const steam = String(msg.steamId || msg.steam_id || '');
        const name = msg.name || 'Unknown';
        const text = msg.message || '';
        const color = msg.color || null;
        db.prepare(
          'INSERT INTO chat_messages (server_id, steam_id, name, message, color) VALUES (?, ?, ?, ?, ?)'
        ).run(serverId, steam, name, text, color);
        this.emit('event', { kind: 'chat', userId, serverId, steamId: steam, name, message: text, color });
        // simple chat-keyword alerts
        this._maybeFireChatAlert(userId, serverId, name, text);
      } catch (_) {}
    });

    client.on('teamChanged', (tc) => {
      this.emit('event', { kind: 'team_changed', userId, serverId, teamChanged: tc });
    });
  }

  _startMapPolling(serverId) {
    if (this.mapPollers.has(serverId)) return;
    const tick = async () => {
      const c = this.clients.get(serverId);
      if (!c || !c.connected) return;
      try {
        const r = await c.getMapMarkers();
        const markers = (r && r.mapMarkers && r.mapMarkers.markers) || [];
        this._diffMarkers(serverId, markers);
      } catch (_) { /* ignore */ }
    };
    const t = setInterval(tick, config.rust.mapPollIntervalMs);
    this.mapPollers.set(serverId, t);
  }

  _diffMarkers(serverId, markers) {
    const prev = this.knownMarkers.get(serverId) || new Map();
    const next = new Map();
    const row = db.prepare('SELECT user_id FROM servers WHERE id = ?').get(serverId);
    if (!row) return;
    const userId = row.user_id;
    const tx = db.transaction(() => {
      const upsert = db.prepare(
        `INSERT INTO map_markers (server_id, marker_id, type, x, y, rotation, steam_id, name, payload_json, updated_at)
         VALUES (@server_id, @marker_id, @type, @x, @y, @rotation, @steam_id, @name, @payload_json, strftime('%s','now'))
         ON CONFLICT(server_id, marker_id) DO UPDATE SET
           type=excluded.type, x=excluded.x, y=excluded.y, rotation=excluded.rotation,
           steam_id=excluded.steam_id, name=excluded.name, payload_json=excluded.payload_json,
           updated_at=strftime('%s','now')`
      );
      for (const m of markers) {
        const id = String(m.id);
        const t = MARKER_NAMES[m.type] || `t${m.type}`;
        const cur = {
          server_id: serverId,
          marker_id: id,
          type: m.type,
          x: m.x ?? null,
          y: m.y ?? null,
          rotation: m.rotation ?? null,
          steam_id: m.steamId ? String(m.steamId) : null,
          name: m.name || null,
          payload_json: JSON.stringify(m),
        };
        upsert.run(cur);
        next.set(id, { ...cur, t });
        if (!prev.has(id)) {
          const evtKind = `${t}_spawn`;
          db.prepare('INSERT INTO events (server_id, kind, payload_json) VALUES (?, ?, ?)').run(serverId, evtKind, JSON.stringify(m));
          this.emit('event', { kind: 'game_event', userId, serverId, type: evtKind, payload: m });
          if (['cargo_ship', 'patrol_helicopter', 'ch47', 'crate'].includes(t)) {
            this._fireAlertsByKind(userId, serverId, t.replace('_ship','').replace('patrol_helicopter','heli'));
          }
        }
      }
      // detect despawns (only certain marker types are interesting)
      for (const [id, p] of prev.entries()) {
        if (!next.has(id)) {
          const t = p.t;
          const evtKind = `${t}_despawn`;
          db.prepare('INSERT INTO events (server_id, kind, payload_json) VALUES (?, ?, ?)').run(serverId, evtKind, JSON.stringify({ id, type: p.type }));
          this.emit('event', { kind: 'game_event', userId, serverId, type: evtKind, payload: { id } });
          // delete from map_markers
          db.prepare('DELETE FROM map_markers WHERE server_id = ? AND marker_id = ?').run(serverId, id);
        }
      }
    });
    tx();
    this.knownMarkers.set(serverId, next);
  }

  _maybeFireChatAlert(userId, serverId, name, text) {
    const alerts = db.prepare(
      `SELECT * FROM alerts WHERE user_id = ? AND (server_id IS NULL OR server_id = ?) AND kind = 'chat' AND enabled = 1`
    ).all(userId, serverId);
    const lower = text.toLowerCase();
    for (const a of alerts) {
      let conds = {};
      try { conds = JSON.parse(a.conditions_json || '{}'); } catch (_) {}
      const kw = (conds.keywords || []).map(s => String(s).toLowerCase());
      if (kw.length === 0 || kw.some(k => lower.includes(k))) {
        this._dispatchAlert(a, { title: `Chat: ${name}`, body: text });
      }
    }
  }

  _fireAlertsFor(userId, serverId, device, kind) {
    const alerts = db.prepare(
      `SELECT * FROM alerts WHERE user_id = ? AND server_id = ? AND kind = ? AND (device_id IS NULL OR device_id = ?) AND enabled = 1`
    ).all(userId, serverId, kind, device.id);
    for (const a of alerts) {
      this._dispatchAlert(a, {
        title: `Alarm: ${device.name}`,
        body: `Smart Alarm "${device.name}" triggered`,
      });
    }
  }

  _fireAlertsByKind(userId, serverId, kind) {
    const alerts = db.prepare(
      `SELECT * FROM alerts WHERE user_id = ? AND (server_id IS NULL OR server_id = ?) AND kind = ? AND enabled = 1`
    ).all(userId, serverId, kind);
    for (const a of alerts) {
      this._dispatchAlert(a, { title: `Event: ${kind}`, body: `${kind} detected on your server` });
    }
  }

  _dispatchAlert(alertRow, { title, body }) {
    const now = Math.floor(Date.now() / 1000);
    if (alertRow.last_fired_at && (now - alertRow.last_fired_at) < (alertRow.cooldown_seconds || 0)) return;
    db.prepare('UPDATE alerts SET last_fired_at = ?, fire_count = fire_count + 1 WHERE id = ?').run(now, alertRow.id);
    let channels = [];
    try { channels = JSON.parse(alertRow.channels_json || '[]'); } catch (_) {}
    db.prepare(
      `INSERT INTO notifications (user_id, server_id, alert_id, kind, title, body, channels, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(alertRow.user_id, alertRow.server_id || null, alertRow.id, alertRow.kind, title, body, channels.join(','), now);

    const notifier = require('../notifications');
    notifier.deliver(alertRow.user_id, { title, body, channels, kind: alertRow.kind, alertId: alertRow.id });
    this.emit('alert', { userId: alertRow.user_id, alertId: alertRow.id, title, body, kind: alertRow.kind });
  }

  // Refresh map data (image + monuments) once paired or when requested
  async refreshMap(serverId) {
    const c = this.clients.get(serverId);
    if (!c || !c.connected) throw new Error('not_connected');
    const r = await c.getMap();
    const m = r.map || {};
    const mons = JSON.stringify(m.monuments || []);
    const jpg = m.jpgImage ? Buffer.from(m.jpgImage) : null;
    db.prepare(
      `UPDATE servers SET map_image = ?, map_width = ?, map_height = ?, map_size = ?, map_oceanmargin = ?, map_seed = ?, map_salt = ?, map_monuments = ?, updated_at = strftime('%s','now') WHERE id = ?`
    ).run(jpg, m.width || null, m.height || null, m.size || null, m.oceanMargin || null, m.seed || null, m.salt || null, mons, serverId);
    return { width: m.width, height: m.height, size: m.size, monuments: m.monuments || [] };
  }

  async refreshDevices(serverId) {
    const c = this.clients.get(serverId);
    if (!c || !c.connected) return;
    const devs = db.prepare('SELECT * FROM devices WHERE server_id = ?').all(serverId);
    for (const d of devs) {
      try {
        const r = await c.getEntityInfo(d.entity_id);
        const info = r.entityInfo || {};
        const value = info.payload && info.payload.value ? 1 : 0;
        db.prepare(
          `UPDATE devices SET state = ?, capacity = ?, has_protection = ?, protection_expiry = ?, contents_json = ?, last_changed_at = strftime('%s','now') WHERE id = ?`
        ).run(
          value,
          info.payload && info.payload.capacity != null ? info.payload.capacity : d.capacity,
          info.payload && info.payload.hasProtection != null ? (info.payload.hasProtection ? 1 : 0) : d.has_protection,
          info.payload && info.payload.protectionExpiry != null ? info.payload.protectionExpiry : d.protection_expiry,
          info.payload && info.payload.items ? JSON.stringify(info.payload.items) : d.contents_json,
          d.id,
        );
      } catch (_) { /* ignore */ }
    }
  }
}

const manager = new RustManager();
module.exports = manager;
module.exports.MARKER_TYPE = MARKER_TYPE;
module.exports.MARKER_NAMES = MARKER_NAMES;
