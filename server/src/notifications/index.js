'use strict';

const push = require('./push');
const email = require('./email');
const discord = require('./discord');
const db = require('../db');

async function deliver(userId, { title, body, channels, kind, alertId, url }) {
  const set = new Set(channels || []);
  if (set.size === 0) set.add('push');

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return;

  const tasks = [];
  if (set.has('push')) tasks.push(push.send(userId, { title, body, url }));
  if (set.has('email')) tasks.push(email.send(user.email, title, body));
  if (set.has('discord')) tasks.push(discord.send(title, body));
  await Promise.allSettled(tasks);

  db.prepare(
    `UPDATE notifications SET delivered = 1 WHERE user_id = ? AND alert_id = ? AND created_at >= strftime('%s','now') - 5`
  ).run(userId, alertId || null);
}

module.exports = { deliver };
