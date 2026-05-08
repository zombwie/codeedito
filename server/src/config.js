'use strict';

require('dotenv').config();

const path = require('path');

const env = process.env.NODE_ENV || 'development';

const config = {
  env,
  isProd: env === 'production',
  port: parseInt(process.env.PORT, 10) || 3000,
  host: process.env.HOST || '0.0.0.0',
  publicUrl: process.env.PUBLIC_URL || 'http://localhost:3000',

  db: {
    path: process.env.DB_PATH || path.join(__dirname, '..', 'data', 'rustbuddy.db'),
  },

  auth: {
    jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
    sessionTtlDays: parseInt(process.env.SESSION_TTL_DAYS, 10) || 30,
    bcryptRounds: 12,
  },

  smtp: {
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT, 10) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM || 'RustBuddy <noreply@localhost>',
  },

  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY,
    priceIds: {
      pro: process.env.STRIPE_PRICE_PRO,
      elite: process.env.STRIPE_PRICE_ELITE,
    },
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  },

  vapid: {
    publicKey: process.env.VAPID_PUBLIC_KEY,
    privateKey: process.env.VAPID_PRIVATE_KEY,
    subject: process.env.VAPID_SUBJECT || 'mailto:admin@localhost',
  },

  discord: {
    webhookUrl: process.env.DISCORD_WEBHOOK_URL,
  },

  limits: {
    free: {
      servers: parseInt(process.env.MAX_SERVERS_FREE, 10) || 2,
      devices: parseInt(process.env.MAX_DEVICES_FREE, 10) || 10,
      alarms: parseInt(process.env.MAX_ALARMS_FREE, 10) || 5,
    },
    pro: {
      servers: parseInt(process.env.MAX_SERVERS_PRO, 10) || 10,
      devices: parseInt(process.env.MAX_DEVICES_PRO, 10) || 100,
      alarms: parseInt(process.env.MAX_ALARMS_PRO, 10) || 50,
    },
    elite: {
      servers: 999,
      devices: 9999,
      alarms: 9999,
    },
  },

  rust: {
    reconnectIntervalMs: parseInt(process.env.RUST_RECONNECT_INTERVAL_MS, 10) || 10000,
    heartbeatIntervalMs: parseInt(process.env.RUST_HEARTBEAT_INTERVAL_MS, 10) || 30000,
    mapPollIntervalMs: parseInt(process.env.MAP_POLL_INTERVAL_MS, 10) || 15000,
  },
};

module.exports = config;
