'use strict';

const express = require('express');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const ALLOWED_KINDS = [
  'alarm', 'cargo_ship', 'patrol_helicopter', 'ch47', 'crate',
  'chat', 'player_online', 'server_offline', 'low_storage', 'heli', 'cargo'
];

router.get('/', (req, res) => {
  const rows = db.prepare(`SELECT * FROM alerts WHERE user_id = ? ORDER BY created_at DESC`).all(req.user.id);
  res.json({ alerts: rows.map(parseAlert) });
});

const createSchema = z.object({
  name: z.string().min(1).max(80),
  kind: z.string().min(1),
  server_id: z.coerce.number().int().nullable().optional(),
  device_id: z.coerce.number().int().nullable().optional(),
  conditions: z.record(z.any()).optional(),
  channels: z.array(z.enum(['push', 'email', 'discord', 'webhook'])).default(['push']),
  cooldown_seconds: z.coerce.number().int().min(0).max(86400).default(60),
  enabled: z.boolean().default(true),
});

router.post('/', (req, res, next) => {
  try {
    const data = createSchema.parse(req.body);
    if (!ALLOWED_KINDS.includes(data.kind)) return res.status(400).json({ error: 'bad_kind' });
    const limit = (config.limits[req.user.plan] || config.limits.free).alarms;
    const count = db.prepare('SELECT COUNT(*) as n FROM alerts WHERE user_id = ?').get(req.user.id).n;
    if (count >= limit) return res.status(402).json({ error: 'plan_limit', limit });

    if (data.server_id) {
      const ok = db.prepare('SELECT 1 FROM servers WHERE id = ? AND user_id = ?').get(data.server_id, req.user.id);
      if (!ok) return res.status(400).json({ error: 'bad_server' });
    }
    if (data.device_id) {
      const ok = db.prepare(`SELECT 1 FROM devices d JOIN servers s ON s.id = d.server_id WHERE d.id = ? AND s.user_id = ?`).get(data.device_id, req.user.id);
      if (!ok) return res.status(400).json({ error: 'bad_device' });
    }
    const info = db.prepare(
      `INSERT INTO alerts (user_id, server_id, device_id, kind, name, enabled, conditions_json, channels_json, cooldown_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      req.user.id,
      data.server_id || null,
      data.device_id || null,
      data.kind,
      data.name,
      data.enabled ? 1 : 0,
      JSON.stringify(data.conditions || {}),
      JSON.stringify(data.channels || ['push']),
      data.cooldown_seconds,
    );
    const row = db.prepare('SELECT * FROM alerts WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ alert: parseAlert(row) });
  } catch (err) { next(err); }
});

router.patch('/:id', (req, res, next) => {
  try {
    const row = db.prepare('SELECT * FROM alerts WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'not_found' });
    const schema = z.object({
      name: z.string().optional(),
      enabled: z.boolean().optional(),
      conditions: z.record(z.any()).optional(),
      channels: z.array(z.string()).optional(),
      cooldown_seconds: z.coerce.number().int().optional(),
    });
    const data = schema.parse(req.body);
    const fields = [];
    const args = [];
    if (data.name != null) { fields.push('name = ?'); args.push(data.name); }
    if (data.enabled != null) { fields.push('enabled = ?'); args.push(data.enabled ? 1 : 0); }
    if (data.conditions != null) { fields.push('conditions_json = ?'); args.push(JSON.stringify(data.conditions)); }
    if (data.channels != null) { fields.push('channels_json = ?'); args.push(JSON.stringify(data.channels)); }
    if (data.cooldown_seconds != null) { fields.push('cooldown_seconds = ?'); args.push(data.cooldown_seconds); }
    if (fields.length === 0) return res.json({ alert: parseAlert(row) });
    args.push(row.id);
    db.prepare(`UPDATE alerts SET ${fields.join(', ')} WHERE id = ?`).run(...args);
    const updated = db.prepare('SELECT * FROM alerts WHERE id = ?').get(row.id);
    res.json({ alert: parseAlert(updated) });
  } catch (err) { next(err); }
});

router.delete('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM alerts WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'not_found' });
  db.prepare('DELETE FROM alerts WHERE id = ?').run(row.id);
  res.json({ ok: true });
});

router.post('/:id/test', async (req, res) => {
  const row = db.prepare('SELECT * FROM alerts WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'not_found' });
  const channels = JSON.parse(row.channels_json || '[]');
  const notifier = require('../notifications');
  await notifier.deliver(req.user.id, { title: `Test: ${row.name}`, body: 'This is a test from RustBuddy.', channels, alertId: row.id, kind: row.kind });
  res.json({ ok: true });
});

router.get('/notifications', (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100'
  ).all(req.user.id);
  res.json({ notifications: rows });
});

function parseAlert(row) {
  return {
    ...row,
    conditions: safeJson(row.conditions_json),
    channels: safeJson(row.channels_json) || [],
    enabled: !!row.enabled,
  };
}
function safeJson(s) { try { return JSON.parse(s); } catch (_) { return null; } }

module.exports = router;
