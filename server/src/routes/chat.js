'use strict';

const express = require('express');
const { z } = require('zod');
const db = require('../db');
const manager = require('../rust/manager');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/:server_id', (req, res) => {
  const server = db.prepare('SELECT id FROM servers WHERE id = ? AND user_id = ?').get(req.params.server_id, req.user.id);
  if (!server) return res.status(404).json({ error: 'not_found' });
  const limit = Math.min(parseInt(req.query.limit, 10) || 100, 500);
  const before = req.query.before ? parseInt(req.query.before, 10) : null;
  const args = [server.id];
  let where = 'server_id = ?';
  if (before) { where += ' AND occurred_at < ?'; args.push(before); }
  args.push(limit);
  const rows = db.prepare(`SELECT * FROM chat_messages WHERE ${where} ORDER BY occurred_at DESC LIMIT ?`).all(...args);
  res.json({ messages: rows.reverse() });
});

router.post('/:server_id', async (req, res, next) => {
  try {
    const schema = z.object({ message: z.string().min(1).max(280) });
    const data = schema.parse(req.body);
    const server = db.prepare('SELECT id FROM servers WHERE id = ? AND user_id = ?').get(req.params.server_id, req.user.id);
    if (!server) return res.status(404).json({ error: 'not_found' });
    const c = manager.getClient(server.id);
    if (!c || !c.connected) return res.status(503).json({ error: 'not_connected' });
    await c.sendTeamMessage(data.message);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
