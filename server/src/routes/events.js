'use strict';

const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 500);
  const serverId = req.query.server_id ? parseInt(req.query.server_id, 10) : null;
  const kind = req.query.kind || null;
  const args = [req.user.id];
  let where = `s.user_id = ?`;
  if (serverId) { where += ' AND e.server_id = ?'; args.push(serverId); }
  if (kind) { where += ' AND e.kind = ?'; args.push(kind); }
  args.push(limit);
  const rows = db.prepare(
    `SELECT e.* FROM events e JOIN servers s ON s.id = e.server_id WHERE ${where} ORDER BY e.occurred_at DESC LIMIT ?`
  ).all(...args);
  res.json({ events: rows.map(r => ({ ...r, payload: safeJson(r.payload_json) })) });
});

function safeJson(s) { try { return JSON.parse(s); } catch (_) { return null; } }

module.exports = router;
