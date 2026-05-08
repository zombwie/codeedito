'use strict';

const express = require('express');
const { z } = require('zod');
const crypto = require('crypto');
const db = require('../db');
const auth = require('../auth');
const { requireAuth, hashApiToken } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/me', (req, res) => {
  res.json({ user: auth.publicUser(req.user) });
});

router.patch('/me', async (req, res, next) => {
  try {
    const schema = z.object({
      display_name: z.string().min(1).max(60).optional(),
      steam_id: z.string().min(1).max(40).optional(),
      password: z.string().min(8).max(120).optional(),
      current_password: z.string().min(1).max(200).optional(),
    });
    const data = schema.parse(req.body);
    if (data.password) {
      if (!data.current_password) return res.status(400).json({ error: 'current_password_required' });
      const ok = await auth.verifyPassword(data.current_password, req.user.password_hash);
      if (!ok) return res.status(401).json({ error: 'invalid_current_password' });
      const hash = await auth.hashPassword(data.password);
      db.prepare('UPDATE users SET password_hash = ?, updated_at = strftime(\'%s\',\'now\') WHERE id = ?').run(hash, req.user.id);
    }
    const fields = [];
    const args = [];
    for (const k of ['display_name', 'steam_id']) if (data[k] != null) { fields.push(`${k} = ?`); args.push(data[k]); }
    if (fields.length) {
      args.push(req.user.id);
      db.prepare(`UPDATE users SET ${fields.join(', ')}, updated_at = strftime('%s','now') WHERE id = ?`).run(...args);
    }
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: auth.publicUser(u) });
  } catch (err) { next(err); }
});

router.delete('/me', async (req, res) => {
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
  res.clearCookie('rb_token');
  res.json({ ok: true });
});

// Push subscriptions
router.post('/push/subscribe', (req, res) => {
  const sub = req.body || {};
  if (!sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
    return res.status(400).json({ error: 'bad_subscription' });
  }
  const ua = req.headers['user-agent'] || null;
  db.prepare(
    `INSERT INTO push_subs (user_id, endpoint, p256dh, auth, user_agent) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent`
  ).run(req.user.id, sub.endpoint, sub.keys.p256dh, sub.keys.auth, ua);
  res.json({ ok: true });
});

router.delete('/push/subscribe', (req, res) => {
  const endpoint = req.body && req.body.endpoint;
  if (endpoint) db.prepare('DELETE FROM push_subs WHERE user_id = ? AND endpoint = ?').run(req.user.id, endpoint);
  res.json({ ok: true });
});

// API tokens (used by Chrome extension)
router.get('/tokens', (req, res) => {
  const rows = db.prepare('SELECT id, name, scopes, last_used_at, created_at FROM api_tokens WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json({ tokens: rows });
});

router.post('/tokens', (req, res) => {
  const name = String((req.body || {}).name || 'extension').slice(0, 80);
  const raw = crypto.randomBytes(24).toString('hex');
  const token = `rb_${raw}`;
  const hash = hashApiToken(token);
  const info = db.prepare('INSERT INTO api_tokens (user_id, name, token_hash) VALUES (?, ?, ?)').run(req.user.id, name, hash);
  res.status(201).json({ id: info.lastInsertRowid, name, token });
});

router.delete('/tokens/:id', (req, res) => {
  db.prepare('DELETE FROM api_tokens WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ ok: true });
});

// FCM credentials (for auto-pair)
router.put('/fcm', (req, res) => {
  const json = JSON.stringify(req.body || {});
  db.prepare(
    `INSERT INTO fcm_credentials (user_id, credentials_json) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET credentials_json = excluded.credentials_json, updated_at = strftime('%s','now')`
  ).run(req.user.id, json);
  const fcm = require('../rust/fcm');
  if (fcm.available) fcm.startListenerForUser(req.user.id).catch(() => {});
  res.json({ ok: true });
});

router.delete('/fcm', (req, res) => {
  const fcm = require('../rust/fcm');
  if (fcm.available) fcm.stopListenerForUser(req.user.id);
  db.prepare('DELETE FROM fcm_credentials WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});

module.exports = router;
