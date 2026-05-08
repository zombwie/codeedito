'use strict';

const nodemailer = require('nodemailer');
const config = require('../config');

let transporter = null;
function tx() {
  if (transporter) return transporter;
  if (!config.smtp.host) return null;
  transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
  return transporter;
}

async function send(to, subject, text, html) {
  const t = tx();
  if (!t) {
    if (!config.isProd) console.log(`[email:dev] To:${to} | ${subject} | ${text}`);
    return;
  }
  await t.sendMail({
    from: config.smtp.from,
    to, subject, text,
    html: html || `<pre>${escapeHtml(text || '')}</pre>`,
  });
}

async function sendVerification(to, link) {
  const subject = 'Verify your RustBuddy email';
  const text = `Welcome to RustBuddy!\n\nVerify your email:\n${link}\n\nIf you didn't sign up, ignore this email.`;
  const html = renderTemplate('Verify your email', `
    <p>Welcome to RustBuddy! Click below to verify your email address.</p>
    <p><a class="btn" href="${link}">Verify email</a></p>
    <p>Or copy this URL into your browser: <code>${link}</code></p>
  `);
  return send(to, subject, text, html);
}

async function sendPasswordReset(to, link) {
  const subject = 'Reset your RustBuddy password';
  const text = `Reset your password using this link (expires in 1 hour):\n${link}`;
  const html = renderTemplate('Reset your password', `
    <p>Click below to reset your RustBuddy password (link expires in 1 hour).</p>
    <p><a class="btn" href="${link}">Reset password</a></p>
    <p>Or copy this URL: <code>${link}</code></p>
    <p>If you didn't request this, ignore the email.</p>
  `);
  return send(to, subject, text, html);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

function renderTemplate(title, contentHtml) {
  return `<!doctype html><html><body style="margin:0;background:#0e0e10;color:#e6e6e6;font-family:system-ui,sans-serif">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center" style="padding:24px">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#17171b;border-radius:12px;overflow:hidden;border:1px solid #2a2a30">
          <tr><td style="padding:24px 24px 0">
            <h1 style="margin:0;color:#ff5722;font-size:22px">RustBuddy</h1>
            <h2 style="font-size:18px;margin:16px 0 0;color:#fff">${escapeHtml(title)}</h2>
          </td></tr>
          <tr><td style="padding:8px 24px 24px;color:#cfcfd2;line-height:1.55">
            ${contentHtml}
            <hr style="border:none;border-top:1px solid #2a2a30;margin:24px 0"/>
            <p style="font-size:12px;color:#8a8a90">RustBuddy &middot; The companion app for Rust+</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body></html>`;
}

module.exports = { send, sendVerification, sendPasswordReset };
