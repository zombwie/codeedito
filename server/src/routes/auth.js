'use strict';

const express = require('express');
const { z } = require('zod');
const auth = require('../auth');
const config = require('../config');
const email = require('../notifications/email');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(120),
  display_name: z.string().min(1).max(60).optional(),
});

router.post('/signup', async (req, res, next) => {
  try {
    const data = signupSchema.parse(req.body);
    if (auth.getUserByEmail(data.email)) return res.status(409).json({ error: 'email_taken' });
    const password_hash = await auth.hashPassword(data.password);
    const u = auth.createUser({ email: data.email, password_hash, display_name: data.display_name });
    const link = `${config.publicUrl}/api/auth/verify?token=${u.verifyToken}`;
    email.sendVerification(u.email, link).catch(() => {});
    const session = auth.createSession(u.id, { ip: req.ip, userAgent: req.headers['user-agent'] });
    setSessionCookie(res, session.token);
    const user = auth.getUserById(u.id);
    res.json({ user: auth.publicUser(user), token: session.token });
  } catch (err) { next(err); }
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

router.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = auth.getUserByEmail(data.email);
    if (!user) return res.status(401).json({ error: 'invalid_credentials' });
    const ok = await auth.verifyPassword(data.password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'invalid_credentials' });
    const session = auth.createSession(user.id, { ip: req.ip, userAgent: req.headers['user-agent'] });
    setSessionCookie(res, session.token);
    res.json({ user: auth.publicUser(user), token: session.token });
  } catch (err) { next(err); }
});

router.post('/logout', requireAuth, (req, res) => {
  if (req.session) auth.destroySession(req.session.id);
  res.clearCookie('rb_token');
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: auth.publicUser(req.user) });
});

router.get('/verify', (req, res) => {
  const token = String(req.query.token || '');
  const db = require('../db');
  const u = db.prepare('SELECT * FROM users WHERE email_verify_token = ?').get(token);
  if (!u) return res.status(400).send('Invalid or expired token');
  auth.setEmailVerified(u.id);
  res.redirect(`${config.publicUrl}/app/#/verified`);
});

router.post('/forgot', async (req, res, next) => {
  try {
    const e = String((req.body || {}).email || '');
    const user = auth.getUserByEmail(e);
    if (user) {
      const token = auth.setPasswordResetToken(user.id);
      const link = `${config.publicUrl}/app/#/reset?token=${token}`;
      email.sendPasswordReset(user.email, link).catch(() => {});
    }
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/reset', async (req, res, next) => {
  try {
    const schema = z.object({ token: z.string(), password: z.string().min(8).max(120) });
    const data = schema.parse(req.body);
    const u = auth.consumePasswordResetToken(data.token);
    if (!u) return res.status(400).json({ error: 'invalid_token' });
    const hash = await auth.hashPassword(data.password);
    auth.updatePassword(u.id, hash);
    auth.destroyAllSessions(u.id);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

function setSessionCookie(res, token) {
  res.cookie('rb_token', token, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    maxAge: config.auth.sessionTtlDays * 86400 * 1000,
    path: '/',
  });
}

module.exports = router;
