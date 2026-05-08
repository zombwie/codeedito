'use strict';

const express = require('express');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const manager = require('../rust/manager');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

function userOwnsServer(userId, serverId) {
  return db.prepare('SELECT 1 FROM servers WHERE id = ? AND user_id = ?').get(serverId, userId);
}

function userOwnsDevice(userId, deviceId) {
  return db.prepare(`SELECT d.* FROM devices d JOIN servers s ON s.id = d.server_id WHERE d.id = ? AND s.user_id = ?`).get(deviceId, userId);
}

router.get('/', (req, res) => {
  const serverId = req.query.server_id ? parseInt(req.query.server_id, 10) : null;
  let rows;
  if (serverId) {
    if (!userOwnsServer(req.user.id, serverId)) return res.status(404).json({ error: 'not_found' });
    rows = db.prepare('SELECT * FROM devices WHERE server_id = ? ORDER BY name').all(serverId);
  } else {
    rows = db.prepare(`SELECT d.* FROM devices d JOIN servers s ON s.id = d.server_id WHERE s.user_id = ? ORDER BY d.name`).all(req.user.id);
  }
  res.json({ devices: rows.map(parseDevice) });
});

const createSchema = z.object({
  server_id: z.coerce.number().int(),
  entity_id: z.string().min(1).max(40),
  type: z.enum(['switch', 'alarm', 'storage_monitor']),
  name: z.string().min(1).max(80),
  icon: z.string().optional(),
  group_name: z.string().optional(),
});

router.post('/', (req, res, next) => {
  try {
    const data = createSchema.parse(req.body);
    if (!userOwnsServer(req.user.id, data.server_id)) return res.status(404).json({ error: 'server_not_found' });

    const limit = (config.limits[req.user.plan] || config.limits.free).devices;
    const count = db.prepare(`SELECT COUNT(*) as n FROM devices d JOIN servers s ON s.id = d.server_id WHERE s.user_id = ?`).get(req.user.id).n;
    if (count >= limit) return res.status(402).json({ error: 'plan_limit', limit });

    const exists = db.prepare('SELECT id FROM devices WHERE server_id = ? AND entity_id = ?').get(data.server_id, data.entity_id);
    if (exists) return res.status(409).json({ error: 'already_paired' });

    const info = db.prepare(
      `INSERT INTO devices (server_id, entity_id, type, name, icon, group_name) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(data.server_id, data.entity_id, data.type, data.name, data.icon || null, data.group_name || null);
    const row = db.prepare('SELECT * FROM devices WHERE id = ?').get(info.lastInsertRowid);

    // Attempt to pull initial state
    const c = manager.getClient(data.server_id);
    if (c && c.connected) {
      c.getEntityInfo(data.entity_id).then(r => {
        const v = r?.entityInfo?.payload?.value ? 1 : 0;
        db.prepare('UPDATE devices SET state = ? WHERE id = ?').run(v, row.id);
      }).catch(() => {});
    }

    res.status(201).json({ device: parseDevice(row) });
  } catch (err) { next(err); }
});

router.patch('/:id', (req, res, next) => {
  try {
    const dev = userOwnsDevice(req.user.id, req.params.id);
    if (!dev) return res.status(404).json({ error: 'not_found' });
    const schema = z.object({
      name: z.string().min(1).max(80).optional(),
      icon: z.string().nullable().optional(),
      group_name: z.string().nullable().optional(),
    });
    const data = schema.parse(req.body);
    const fields = [];
    const args = [];
    for (const k of ['name', 'icon', 'group_name']) if (data[k] !== undefined) { fields.push(`${k} = ?`); args.push(data[k]); }
    if (fields.length === 0) return res.json({ device: parseDevice(dev) });
    args.push(dev.id);
    db.prepare(`UPDATE devices SET ${fields.join(', ')} WHERE id = ?`).run(...args);
    const row = db.prepare('SELECT * FROM devices WHERE id = ?').get(dev.id);
    res.json({ device: parseDevice(row) });
  } catch (err) { next(err); }
});

router.delete('/:id', (req, res) => {
  const dev = userOwnsDevice(req.user.id, req.params.id);
  if (!dev) return res.status(404).json({ error: 'not_found' });
  db.prepare('DELETE FROM devices WHERE id = ?').run(dev.id);
  res.json({ ok: true });
});

router.post('/:id/toggle', async (req, res, next) => {
  try {
    const dev = userOwnsDevice(req.user.id, req.params.id);
    if (!dev) return res.status(404).json({ error: 'not_found' });
    if (dev.type !== 'switch') return res.status(400).json({ error: 'not_a_switch' });
    const c = manager.getClient(dev.server_id);
    if (!c || !c.connected) return res.status(503).json({ error: 'not_connected' });
    const value = (req.body && typeof req.body.value === 'boolean') ? req.body.value : !dev.state;
    if (value) await c.turnSmartSwitchOn(dev.entity_id); else await c.turnSmartSwitchOff(dev.entity_id);
    db.prepare('UPDATE devices SET state = ?, last_changed_at = strftime(\'%s\',\'now\') WHERE id = ?').run(value ? 1 : 0, dev.id);
    res.json({ ok: true, state: value });
  } catch (err) { next(err); }
});

router.post('/:id/refresh', async (req, res, next) => {
  try {
    const dev = userOwnsDevice(req.user.id, req.params.id);
    if (!dev) return res.status(404).json({ error: 'not_found' });
    const c = manager.getClient(dev.server_id);
    if (!c || !c.connected) return res.status(503).json({ error: 'not_connected' });
    const r = await c.getEntityInfo(dev.entity_id);
    const info = r.entityInfo || {};
    const v = info.payload && info.payload.value ? 1 : 0;
    db.prepare(
      `UPDATE devices SET state = ?, capacity = ?, has_protection = ?, protection_expiry = ?, contents_json = ?, last_changed_at = strftime('%s','now') WHERE id = ?`
    ).run(
      v,
      info.payload?.capacity ?? dev.capacity,
      info.payload?.hasProtection != null ? (info.payload.hasProtection ? 1 : 0) : dev.has_protection,
      info.payload?.protectionExpiry ?? dev.protection_expiry,
      info.payload?.items ? JSON.stringify(info.payload.items) : dev.contents_json,
      dev.id,
    );
    const row = db.prepare('SELECT * FROM devices WHERE id = ?').get(dev.id);
    res.json({ device: parseDevice(row) });
  } catch (err) { next(err); }
});

function parseDevice(d) {
  if (!d) return d;
  return { ...d, contents: safeJson(d.contents_json) };
}
function safeJson(s) { try { return JSON.parse(s); } catch (_) { return null; } }

module.exports = router;
