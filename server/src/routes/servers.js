'use strict';

const express = require('express');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const manager = require('../rust/manager');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

function planLimit(plan, key) {
  return (config.limits[plan] || config.limits.free)[key];
}

router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT id, name, ip, port, status, status_detail, last_connected_at, last_seen_online,
           map_width, map_height, map_size, enabled, created_at
    FROM servers WHERE user_id = ? ORDER BY created_at DESC
  `).all(req.user.id);
  res.json({ servers: rows });
});

router.get('/:id', (req, res) => {
  const row = getServer(req.user.id, req.params.id);
  if (!row) return res.status(404).json({ error: 'not_found' });
  const c = manager.getClient(row.id);
  res.json({
    server: stripBlobs(row),
    runtime: c ? c.status() : { connected: false },
  });
});

const pairSchema = z.object({
  name: z.string().min(1).max(80),
  ip: z.string().min(3).max(120),
  port: z.coerce.number().int().min(1).max(65535),
  player_id: z.string().min(3).max(40),
  player_token: z.string().min(1).max(80),
  use_facepunch_proxy: z.boolean().optional(),
});

router.post('/', (req, res, next) => {
  try {
    const data = pairSchema.parse(req.body);
    const count = db.prepare('SELECT COUNT(*) as n FROM servers WHERE user_id = ?').get(req.user.id).n;
    const max = planLimit(req.user.plan, 'servers');
    if (count >= max) return res.status(402).json({ error: 'plan_limit', limit: max });

    const exists = db.prepare('SELECT id FROM servers WHERE user_id = ? AND ip = ? AND port = ?')
      .get(req.user.id, data.ip, data.port);
    if (exists) return res.status(409).json({ error: 'already_paired' });

    const info = db.prepare(
      `INSERT INTO servers (user_id, name, ip, port, player_id, player_token, use_facepunch_proxy)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(req.user.id, data.name, data.ip, data.port, data.player_id, data.player_token, data.use_facepunch_proxy ? 1 : 0);

    const row = db.prepare('SELECT * FROM servers WHERE id = ?').get(info.lastInsertRowid);
    manager.addServer(row);
    res.status(201).json({ server: stripBlobs(row) });
  } catch (err) { next(err); }
});

router.patch('/:id', (req, res, next) => {
  try {
    const row = getServer(req.user.id, req.params.id);
    if (!row) return res.status(404).json({ error: 'not_found' });
    const schema = z.object({
      name: z.string().min(1).max(80).optional(),
      enabled: z.boolean().optional(),
      use_facepunch_proxy: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    const fields = [];
    const args = [];
    for (const k of ['name']) if (data[k] != null) { fields.push(`${k} = ?`); args.push(data[k]); }
    if (data.enabled != null) { fields.push('enabled = ?'); args.push(data.enabled ? 1 : 0); }
    if (data.use_facepunch_proxy != null) { fields.push('use_facepunch_proxy = ?'); args.push(data.use_facepunch_proxy ? 1 : 0); }
    if (fields.length === 0) return res.json({ server: stripBlobs(row) });
    args.push(row.id);
    db.prepare(`UPDATE servers SET ${fields.join(', ')}, updated_at = strftime('%s','now') WHERE id = ?`).run(...args);
    const updated = db.prepare('SELECT * FROM servers WHERE id = ?').get(row.id);
    manager.removeServer(row.id);
    if (updated.enabled) manager.addServer(updated);
    res.json({ server: stripBlobs(updated) });
  } catch (err) { next(err); }
});

router.delete('/:id', (req, res) => {
  const row = getServer(req.user.id, req.params.id);
  if (!row) return res.status(404).json({ error: 'not_found' });
  manager.removeServer(row.id);
  db.prepare('DELETE FROM servers WHERE id = ?').run(row.id);
  res.json({ ok: true });
});

router.post('/:id/refresh-map', async (req, res, next) => {
  try {
    const row = getServer(req.user.id, req.params.id);
    if (!row) return res.status(404).json({ error: 'not_found' });
    const data = await manager.refreshMap(row.id);
    res.json({ ok: true, map: data });
  } catch (err) { next(err); }
});

router.get('/:id/map.jpg', (req, res) => {
  const row = getServer(req.user.id, req.params.id);
  if (!row || !row.map_image) return res.status(404).end();
  res.set('Content-Type', 'image/jpeg');
  res.set('Cache-Control', 'private, max-age=300');
  res.send(row.map_image);
});

router.get('/:id/markers', (req, res) => {
  const row = getServer(req.user.id, req.params.id);
  if (!row) return res.status(404).json({ error: 'not_found' });
  const markers = db.prepare('SELECT marker_id, type, x, y, rotation, steam_id, name, payload_json, updated_at FROM map_markers WHERE server_id = ?')
    .all(row.id)
    .map(m => ({ ...m, payload: safeJson(m.payload_json) }));
  res.json({ markers });
});

router.get('/:id/info', async (req, res, next) => {
  try {
    const row = getServer(req.user.id, req.params.id);
    if (!row) return res.status(404).json({ error: 'not_found' });
    const c = manager.getClient(row.id);
    if (!c) return res.status(503).json({ error: 'no_client' });
    const info = await c.getInfo();
    const time = await c.getTime();
    const team = await c.getTeamInfo();
    res.json({ info: info.info || info, time: time.time || time, team: team.teamInfo || team });
  } catch (err) { next(err); }
});

router.post('/:id/reconnect', (req, res) => {
  const row = getServer(req.user.id, req.params.id);
  if (!row) return res.status(404).json({ error: 'not_found' });
  manager.removeServer(row.id);
  manager.addServer(row);
  res.json({ ok: true });
});

function getServer(userId, id) {
  return db.prepare('SELECT * FROM servers WHERE id = ? AND user_id = ?').get(id, userId);
}

function stripBlobs(s) {
  if (!s) return s;
  const { map_image, ...rest } = s;
  return rest;
}

function safeJson(s) {
  try { return JSON.parse(s); } catch (_) { return null; }
}

module.exports = router;
