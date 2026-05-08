'use strict';

const webpush = require('web-push');
const db = require('../db');
const config = require('../config');

let configured = false;
function ensureConfigured() {
  if (configured) return true;
  if (!config.vapid.publicKey || !config.vapid.privateKey) return false;
  webpush.setVapidDetails(config.vapid.subject, config.vapid.publicKey, config.vapid.privateKey);
  configured = true;
  return true;
}

async function send(userId, { title, body, url }) {
  if (!ensureConfigured()) return;
  const subs = db.prepare('SELECT * FROM push_subs WHERE user_id = ?').all(userId);
  const payload = JSON.stringify({ title, body, url: url || '/dashboard' });
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        payload,
        { TTL: 60 * 5 }
      );
    } catch (err) {
      if (err.statusCode === 410 || err.statusCode === 404) {
        db.prepare('DELETE FROM push_subs WHERE id = ?').run(s.id);
      }
    }
  }
}

module.exports = { send };
