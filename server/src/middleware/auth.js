'use strict';

const auth = require('../auth');
const db = require('../db');
const crypto = require('crypto');

function getTokenFromReq(req) {
  const c = req.cookies && req.cookies.rb_token;
  if (c) return c;
  const h = req.headers.authorization;
  if (h && h.startsWith('Bearer ')) return h.slice(7);
  return null;
}

function hashApiToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function tryApiToken(req) {
  const h = req.headers['x-api-token'];
  if (!h) return null;
  const tokenHash = hashApiToken(h);
  const row = db.prepare('SELECT * FROM api_tokens WHERE token_hash = ?').get(tokenHash);
  if (!row) return null;
  db.prepare('UPDATE api_tokens SET last_used_at = strftime(\'%s\',\'now\') WHERE id = ?').run(row.id);
  const user = auth.getUserById(row.user_id);
  return { user, token: row };
}

function requireAuth(req, res, next) {
  // Try API token first (for Chrome extension and integrations)
  const api = tryApiToken(req);
  if (api && api.user) {
    req.user = api.user;
    req.apiToken = api.token;
    return next();
  }
  const token = getTokenFromReq(req);
  const ctx = auth.verifySessionToken(token);
  if (!ctx) return res.status(401).json({ error: 'unauthorized' });
  req.user = ctx.user;
  req.session = ctx.session;
  next();
}

function optionalAuth(req, res, next) {
  const api = tryApiToken(req);
  if (api && api.user) {
    req.user = api.user;
    req.apiToken = api.token;
    return next();
  }
  const token = getTokenFromReq(req);
  const ctx = auth.verifySessionToken(token);
  if (ctx) {
    req.user = ctx.user;
    req.session = ctx.session;
  }
  next();
}

function requirePlan(...plans) {
  return function (req, res, next) {
    if (!req.user) return res.status(401).json({ error: 'unauthorized' });
    if (!plans.includes(req.user.plan)) {
      return res.status(402).json({ error: 'plan_required', required: plans });
    }
    next();
  };
}

module.exports = { requireAuth, optionalAuth, requirePlan, hashApiToken };
