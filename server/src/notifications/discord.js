'use strict';

const axios = require('axios');
const config = require('../config');

async function send(title, body, opts = {}) {
  const url = opts.webhookUrl || config.discord.webhookUrl;
  if (!url) return;
  const payload = {
    username: 'RustBuddy',
    embeds: [{
      title: title || 'Notification',
      description: body || '',
      color: 0xff5722,
      timestamp: new Date().toISOString(),
    }],
  };
  try { await axios.post(url, payload, { timeout: 5000 }); } catch (_) { /* ignore */ }
}

module.exports = { send };
