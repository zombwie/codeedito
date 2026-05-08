'use strict';

const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('./config');
const db = require('./db');

const TTL_MS = config.auth.sessionTtlDays * 86400 * 1000;

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

async function hashPassword(pw) {
  return bcrypt.hash(pw, config.auth.bcryptRounds);
}

async function verifyPassword(pw, hash) {
  return bcrypt.compare(pw, hash);
}

function createUser({ email, password_hash, display_name }) {
  const now = Math.floor(Date.now() / 1000);
  const verifyToken = randomToken();
  const stmt = db.prepare(
    `INSERT INTO users (email, password_hash, display_name, email_verify_token, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const info = stmt.run(email.toLowerCase(), password_hash, display_name || null, verifyToken, now, now);
  return { id: info.lastInsertRowid, email: email.toLowerCase(), display_name, verifyToken };
}

function getUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
}

function getUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function createSession(userId, { ip, userAgent } = {}) {
  const id = randomToken();
  const expiresAt = Math.floor((Date.now() + TTL_MS) / 1000);
  db.prepare(
    `INSERT INTO sessions (id, user_id, ip, user_agent, expires_at) VALUES (?, ?, ?, ?, ?)`
  ).run(id, userId, ip || null, userAgent || null, expiresAt);
  const token = jwt.sign({ sid: id, uid: userId }, config.auth.jwtSecret, { expiresIn: `${config.auth.sessionTtlDays}d` });
  return { token, sessionId: id, expiresAt };
}

function destroySession(sessionId) {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
}

function destroyAllSessions(userId) {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

function verifySessionToken(token) {
  if (!token) return null;
  let decoded;
  try {
    decoded = jwt.verify(token, config.auth.jwtSecret);
  } catch (_) {
    return null;
  }
  const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(decoded.sid);
  if (!session) return null;
  if (session.expires_at < Math.floor(Date.now() / 1000)) {
    destroySession(session.id);
    return null;
  }
  if (session.user_id !== decoded.uid) return null;
  const user = getUserById(decoded.uid);
  if (!user) return null;
  return { user, session };
}

function setEmailVerified(userId) {
  db.prepare('UPDATE users SET email_verified = 1, email_verify_token = NULL, updated_at = strftime(\'%s\',\'now\') WHERE id = ?').run(userId);
}

function setPasswordResetToken(userId) {
  const token = randomToken();
  const expires = Math.floor(Date.now() / 1000) + 3600;
  db.prepare('UPDATE users SET password_reset_token = ?, password_reset_expires = ? WHERE id = ?').run(token, expires, userId);
  return token;
}

function consumePasswordResetToken(token) {
  const u = db.prepare('SELECT * FROM users WHERE password_reset_token = ? AND password_reset_expires > strftime(\'%s\',\'now\')').get(token);
  if (!u) return null;
  db.prepare('UPDATE users SET password_reset_token = NULL, password_reset_expires = NULL WHERE id = ?').run(u.id);
  return u;
}

function updatePassword(userId, password_hash) {
  db.prepare('UPDATE users SET password_hash = ?, updated_at = strftime(\'%s\',\'now\') WHERE id = ?').run(password_hash, userId);
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    display_name: u.display_name,
    plan: u.plan,
    steam_id: u.steam_id,
    email_verified: !!u.email_verified,
    created_at: u.created_at,
  };
}

module.exports = {
  randomToken,
  hashPassword,
  verifyPassword,
  createUser,
  getUserByEmail,
  getUserById,
  createSession,
  destroySession,
  destroyAllSessions,
  verifySessionToken,
  setEmailVerified,
  setPasswordResetToken,
  consumePasswordResetToken,
  updatePassword,
  publicUser,
};
