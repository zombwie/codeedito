'use strict';

const path = require('path');
const http = require('http');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const config = require('./config');
const { notFound, errorHandler } = require('./middleware/error');
const ws = require('./ws');
const manager = require('./rust/manager');

// Initialize DB schema
require('./db');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: false, // we serve a SPA + marketing assets; configure per response in nginx
}));
app.use(compression());
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(cookieParser());

// Stripe webhook needs raw body and is mounted before json parser
app.use('/api/billing/webhook', require('./routes/billing'));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

const apiLimiter = rateLimit({
  windowMs: 60_000, max: 300, standardHeaders: true, legacyHeaders: false,
});
app.use('/api', apiLimiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60_000, max: 30, standardHeaders: true,
});

// Routes
app.use('/api/auth', authLimiter, require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/servers', require('./routes/servers'));
app.use('/api/devices', require('./routes/devices'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/events', require('./routes/events'));
app.use('/api/chat', require('./routes/chat'));
app.use('/api/billing', require('./routes/billing'));

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    version: require('../package.json').version,
    env: config.env,
    rust_servers_active: Array.from(manager.clients.values()).filter(c => c.connected).length,
  });
});

app.get('/api/config', (req, res) => {
  res.json({
    publicUrl: config.publicUrl,
    vapidPublicKey: config.vapid.publicKey || null,
    plans: ['free', 'pro', 'elite'],
    stripeEnabled: !!config.stripe.secretKey,
  });
});

// Serve static frontends
const webDir = path.resolve(__dirname, '..', '..', 'web');
const marketingDir = path.resolve(__dirname, '..', '..', 'marketing');

app.use('/app', express.static(webDir, { extensions: ['html'] }));
app.get('/app/*', (req, res) => res.sendFile(path.join(webDir, 'index.html')));

app.use('/', express.static(marketingDir, { extensions: ['html'] }));

app.use('/api/*', notFound);
app.use(errorHandler);

const server = http.createServer(app);
ws.attach(server);

server.listen(config.port, config.host, () => {
  console.log(`[rustbuddy] listening on http://${config.host}:${config.port} (${config.env})`);
  manager.start();
  const fcm = require('./rust/fcm');
  if (fcm.available) fcm.bootAll();
});

function shutdown() {
  console.log('[rustbuddy] shutting down');
  manager.stop();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
