#!/usr/bin/env node
'use strict';
/**
 * Static site generator for the marketing/blog folder.
 * Reads page metadata + body, wraps each in shared header/footer with proper SEO tags,
 * and writes the final HTML files into ../marketing.
 *
 * Run: `node scripts/build-marketing.js`
 *
 * The generated files are committed; this script can be re-run any time content changes.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'marketing');
const SITE = {
  name: 'RustBuddy',
  url: 'https://rustbuddy.example.com',
  description: 'Rust+ companion app: smart device control, live map, raid alarms, team chat. Free plan available.',
  twitter: '@rustbuddyapp',
};

const NAV = `
  <header class="nav"><div class="container inner">
    <a class="brand" href="/"><span class="logo">R</span> RustBuddy</a>
    <nav class="links">
      <a href="/features.html">Features</a>
      <a href="/pricing.html">Pricing</a>
      <a href="/download.html">Download</a>
      <a href="/blog/">Blog</a>
      <a href="/docs.html">Docs</a>
    </nav>
    <a class="btn" href="/app/">Sign in</a>
    <a class="btn primary" href="/app/#/signup">Start free</a>
  </div></header>
`;

const FOOTER = `
  <footer><div class="container row">
    <div>© <span id="y"></span> RustBuddy. Not affiliated with Facepunch Studios. Rust is a trademark of Facepunch Studios.</div>
    <div class="links">
      <a href="/privacy.html">Privacy</a>
      <a href="/terms.html">Terms</a>
      <a href="/security.html">Security</a>
      <a href="/contact.html">Contact</a>
      <a href="/blog/">Blog</a>
    </div>
  </div></footer>
  <script>document.getElementById('y').textContent = new Date().getFullYear();</script>
`;

function layout({ title, description, canonical, body, ogImage = '/img/og-image.png', schema }) {
  const url = SITE.url + canonical;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title>
<meta name="description" content="${escape(description)}"/>
<link rel="canonical" href="${url}"/>
<meta property="og:title" content="${escape(title)}"/>
<meta property="og:description" content="${escape(description)}"/>
<meta property="og:type" content="website"/>
<meta property="og:url" content="${url}"/>
<meta property="og:image" content="${ogImage}"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:site" content="${SITE.twitter}"/>
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml"/>
<link rel="stylesheet" href="/css/site.css"/>
${schema ? `<script type="application/ld+json">${JSON.stringify(schema)}</script>` : ''}
</head>
<body>
${NAV}
${body}
${FOOTER}
</body>
</html>`;
}

function escape(s) { return String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c])); }

const PAGES = [
  {
    file: 'features.html', canonical: '/features.html',
    title: 'Features — RustBuddy: smart device control, live map, raid alerts',
    description: 'Every Rust+ feature in one dashboard: smart switches, alarms, storage monitors, live map markers, team chat, automated raid alerts via push, email, Discord and webhooks.',
    body: `
<section class="hero" style="padding:60px 0 30px">
  <div class="container">
    <h1>Built for tribes that don't sleep</h1>
    <p class="lead" style="max-width:640px">RustBuddy turns the official Rust+ socket into a real cockpit: dashboards, history, automations, multi-server, and a Chrome extension you actually want to use.</p>
  </div>
</section>
<section><div class="container">
<h2>Smart device control</h2>
<p class="sub">Pair switches, alarms and storage monitors. Flip them anywhere. Group them by base. Audit every state change.</p>
<div class="feature-grid">
  <div class="feature"><div class="icon">⚡</div><h3>Switches</h3><p>One-tap toggle. Bulk actions for entire bases. Auto-off cooldown timers.</p></div>
  <div class="feature"><div class="icon">⏰</div><h3>Smart Alarms</h3><p>Triggers feed straight into the alert engine. Per-alarm cooldown and routing.</p></div>
  <div class="feature"><div class="icon">▤</div><h3>Storage monitors</h3><p>Live inventory snapshots. Alert when low on stone, scrap or sulfur.</p></div>
</div>
</div></section>
<section><div class="container">
<h2>Live server map</h2>
<p class="sub">15-second polling on cargo ship, patrol heli, CH47, locked crates and teammates. Auto despawn detection. Heli logs.</p>
<div class="split">
  <div class="mockup"><div class="bar"><i></i><i></i><i></i></div><img src="/img/og-image.png" alt="Live map"/></div>
  <div>
    <ul style="color:var(--muted)">
      <li>Cargo ship spawn / despawn timeline</li>
      <li>Heli kill detection (when its marker disappears with a crate appearing)</li>
      <li>Vendor location index</li>
      <li>Teammate position dots</li>
    </ul>
  </div>
</div>
</div></section>
<section><div class="container">
<h2>Alerts that route to where you'll actually see them</h2>
<p class="sub">Push, email, Discord webhooks and HTTP webhooks. Per-alert cooldowns, server scoping and keyword filters for chat triggers.</p>
<div class="feature-grid">
  <div class="feature"><div class="icon">🔔</div><h3>Push</h3><p>Web Push to phone / desktop. Works even when the dashboard is closed.</p></div>
  <div class="feature"><div class="icon">✉</div><h3>Email</h3><p>Plain-text + branded HTML. Bring your SMTP.</p></div>
  <div class="feature"><div class="icon">🔌</div><h3>Discord & Webhooks</h3><p>Drop in a Discord webhook URL. Or fire any HTTP webhook with the event payload.</p></div>
</div>
</div></section>
<section><div class="container">
<h2>Chrome extension</h2>
<p class="sub">Toolbar control of every device, server status, chat and live notifications — without opening the dashboard.</p>
<div class="split">
<div>
  <ul style="color:var(--muted)">
    <li>Token-scoped, no credential reuse</li>
    <li>Background polling for new alerts</li>
    <li>Send team chat from the popup</li>
    <li>Map preview & event stream</li>
  </ul>
  <a class="btn primary" href="/download.html">Get the extension</a>
</div>
<div class="mockup"><div class="bar"><i></i><i></i><i></i></div><img src="/img/og-image.png" alt="Chrome extension"/></div>
</div>
</div></section>`,
  },

  {
    file: 'pricing.html', canonical: '/pricing.html',
    title: 'Pricing — RustBuddy',
    description: 'Free for 2 servers and 10 devices. Pro $4.99/mo for tribes. Elite $14.99/mo for clans and self-hosters.',
    schema: { '@context': 'https://schema.org', '@type': 'Product', name: 'RustBuddy', description: 'Rust+ companion', offers: [
      { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Pro', price: '4.99', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Elite', price: '14.99', priceCurrency: 'USD' },
    ] },
    body: `
<section><div class="container">
<h2 style="text-align:center">Simple, honest pricing</h2>
<p class="sub" style="margin:0 auto 36px;text-align:center">Free for solo players. Pro for tribes. Elite for clans and self-hosters.</p>
<div class="pricing-grid">
  <div class="tier"><h3>Free</h3><div class="price">$0<small>/mo</small></div>
    <ul><li>2 servers</li><li>10 devices</li><li>5 alert rules</li><li>Push notifications</li><li>Live map</li><li>Team chat</li></ul>
    <a class="btn" href="/app/#/signup">Start free</a></div>
  <div class="tier popular"><h3>Pro</h3><div class="price">$4.99<small>/mo</small></div>
    <ul><li>10 servers</li><li>100 devices</li><li>50 alert rules</li><li>Email + Discord</li><li>Storage history</li><li>7-day trial</li></ul>
    <a class="btn primary" href="/app/#/signup">Start Pro trial</a></div>
  <div class="tier"><h3>Elite</h3><div class="price">$14.99<small>/mo</small></div>
    <ul><li>Unlimited servers/devices</li><li>Webhook integrations</li><li>API token access</li><li>Self-host license</li><li>Priority support</li></ul>
    <a class="btn" href="/app/#/signup">Get Elite</a></div>
</div>
</div></section>
<section><div class="container">
<h2>Cancel anytime, refund the first 30 days</h2>
<p class="sub">No annual lock-in. We bill via Stripe. Prefer to self-host the whole stack? Buy a one-time Elite license and run it on a $5 VPS.</p>
</div></section>`,
  },

  {
    file: 'download.html', canonical: '/download.html',
    title: 'Download — RustBuddy mobile, web and Chrome extension',
    description: 'Use RustBuddy from any browser, install the PWA on iOS or Android, or grab the Chrome extension for one-click control.',
    body: `
<section><div class="container">
<h2>Install RustBuddy</h2>
<p class="sub">RustBuddy runs anywhere a browser does. Pick your favorite.</p>
<div class="feature-grid">
<div class="feature"><div class="icon">🌐</div><h3>Web app</h3><p>No install. Sign in at <a href="/app/">/app/</a> in any modern browser.</p><a class="btn primary" href="/app/">Open web app</a></div>
<div class="feature"><div class="icon">📱</div><h3>Mobile (PWA)</h3><p>Open <a href="/app/">/app/</a> on iOS or Android, then "Add to Home Screen". Native push.</p><a class="btn" href="/app/">Install on phone</a></div>
<div class="feature"><div class="icon">🧩</div><h3>Chrome extension</h3><p>Control devices and read chat from the toolbar. Background notifications.</p><a class="btn" href="https://chrome.google.com/webstore/" rel="nofollow">Get extension</a></div>
</div>
</div></section>
<section><div class="container">
<h2>Self-host with Docker</h2>
<p class="sub">One <code>docker compose up -d</code> away. SQLite by default, swap to Postgres for clans.</p>
<pre><code># clone, configure, run
git clone https://github.com/your-org/rustbuddy.git
cd rustbuddy
cp server/.env.example server/.env  # edit values
docker compose up -d</code></pre>
<a class="btn primary" href="/docs.html#self-host">Read the self-host guide</a>
</div></section>`,
  },

  {
    file: 'contact.html', canonical: '/contact.html',
    title: 'Contact — RustBuddy',
    description: 'Get in touch with the RustBuddy team for support, partnerships or feedback.',
    body: `<section><div class="container" style="max-width:680px"><h2>Contact us</h2><p class="sub">Support, security disclosures, partnerships — we read everything.</p>
<ul style="color:var(--muted)">
<li>Support: <a href="mailto:support@rustbuddy.example.com">support@rustbuddy.example.com</a></li>
<li>Security: <a href="mailto:security@rustbuddy.example.com">security@rustbuddy.example.com</a></li>
<li>Press / partnerships: <a href="mailto:hello@rustbuddy.example.com">hello@rustbuddy.example.com</a></li>
<li>Discord community: <a href="#">discord.gg/rustbuddy</a></li>
<li>X / Twitter: <a href="#">@rustbuddyapp</a></li>
</ul>
</div></section>`,
  },

  {
    file: 'privacy.html', canonical: '/privacy.html',
    title: 'Privacy Policy — RustBuddy',
    description: 'How RustBuddy handles your data: what we store, what we never see, who we share with (no one).',
    body: `<article class="post"><header><h1>Privacy Policy</h1><p class="meta">Last updated: ${today()}</p></header>
<p>This document covers how RustBuddy ("we", "us") handles personal data. Plain English first; legalese later.</p>
<h2>What we store</h2>
<ul><li>Your email and a salted bcrypt hash of your password.</li><li>Your paired Rust servers (IP, port, in-game player ID and the player token issued to your phone by the game). These are required to talk to the Rust+ socket on your behalf.</li><li>Smart device pairings, alarm history, chat history (so you can scroll back).</li><li>Notification logs.</li></ul>
<h2>What we don't store</h2>
<ul><li>We never see your Steam credentials. Pairing uses Rust+ tokens, not Steam login.</li><li>We don't track your browsing outside RustBuddy, set advertising cookies, or sell anything to anyone.</li></ul>
<h2>Cookies</h2><p>One session cookie (<code>rb_token</code>) for sign-in. Stripe sets its own cookies on its checkout page, which we don't host.</p>
<h2>Data sharing</h2><p>None. The only third parties we send data to are: your SMTP provider when you ask us to email you, your Discord webhook when you ask us to, and Stripe when you upgrade.</p>
<h2>Your rights</h2><p>You can export, edit or delete your data at any time from Settings. Deletes are immediate and cascading.</p>
<h2>Contact</h2><p>Privacy questions: <a href="mailto:privacy@rustbuddy.example.com">privacy@rustbuddy.example.com</a>.</p>
</article>`,
  },

  {
    file: 'terms.html', canonical: '/terms.html',
    title: 'Terms of Service — RustBuddy',
    description: 'The rules for using RustBuddy. Be cool. Don\'t cheat. Don\'t resell.',
    body: `<article class="post"><header><h1>Terms of Service</h1><p class="meta">Last updated: ${today()}</p></header>
<p>By using RustBuddy you agree to these terms. They are designed to be reasonable.</p>
<h2>Acceptable use</h2><ul><li>You must be 13 or older.</li><li>Don't use RustBuddy to break Facepunch's <a href="https://www.facepunch.com/legal/eula" rel="nofollow">EULA</a> or attack other players outside the game.</li><li>Don't reverse-engineer, scrape, or wrap the API for resale.</li></ul>
<h2>Service availability</h2><p>We aim for high uptime but offer no SLA on the free tier. Pro/Elite users get email priority and a 99.5% target.</p>
<h2>Subscriptions</h2><p>Billed via Stripe. Cancel anytime in Settings. First-month refunds offered no questions asked.</p>
<h2>Termination</h2><p>We may suspend accounts that abuse the API, ship spam, or violate the Rust EULA. We will email you first.</p>
<h2>Disclaimers</h2><p>Provided "as is". Not affiliated with Facepunch Studios. Rust is a trademark of Facepunch.</p>
</article>`,
  },

  {
    file: 'security.html', canonical: '/security.html',
    title: 'Security — RustBuddy',
    description: 'How RustBuddy keeps your account, tokens and Rust+ socket connections safe.',
    body: `<article class="post"><header><h1>Security overview</h1><p class="meta">Last updated: ${today()}</p></header>
<h2>Authentication</h2><p>Bcrypt-hashed passwords (cost 12). HTTP-only, SameSite=Lax session cookies signed with HS256 JWTs. Sessions stored server-side and revocable.</p>
<h2>Rust+ tokens</h2><p>Rust+ player tokens are stored in our database. They are scoped to the Rust server they were issued for and can only be used to talk to that server's RCON-less companion socket. They cannot be used to log into your Steam account.</p>
<h2>API tokens</h2><p>API tokens for the Chrome extension are SHA-256 hashed at rest. The plaintext is shown to you exactly once at creation.</p>
<h2>Transport</h2><p>HTTPS-only in production, HSTS preloaded. WebSocket frames carried over the same TLS connection.</p>
<h2>Rate limiting</h2><p>Per-IP rate limits on every endpoint. Stricter limits on auth and pairing.</p>
<h2>Disclosures</h2><p>Email <a href="mailto:security@rustbuddy.example.com">security@rustbuddy.example.com</a>. We acknowledge within 48h, fix critical issues within 7 days, and credit reporters in our hall of fame.</p>
</article>`,
  },

  {
    file: 'docs.html', canonical: '/docs.html',
    title: 'Documentation — RustBuddy',
    description: 'How to pair your server, control devices, set up alerts, and self-host RustBuddy.',
    body: `<article class="post"><header><h1>RustBuddy documentation</h1><p class="meta">Quick start, pairing, alerts and self-hosting.</p></header>
<h2 id="quickstart">Quick start</h2>
<ol><li>Sign up at <a href="/app/">/app/</a>.</li><li>Pair a server (in-game Rust+ menu, or via FCM listener).</li><li>Pair smart devices.</li><li>Create alerts under "Alerts".</li></ol>

<h2 id="pairing">Pairing your server</h2>
<p>The fastest way is the FCM auto-pair: run our helper once and any server you pair from the in-game Rust+ menu lands in your dashboard automatically.</p>
<pre><code>npx @liamcottle/rustplus.js fcm-register
# Outputs a JSON file. Paste its contents into Settings → FCM credentials.</code></pre>
<p>Manual pairing also works. From in-game press <kbd>Esc → Rust+ → Pair Server</kbd> and copy the four values into "+ Pair server".</p>

<h2 id="devices">Pairing smart devices</h2>
<p>Hold <kbd>USE</kbd> on a Smart Switch / Smart Alarm / Storage Monitor and choose "Pair with Rust+". Either FCM picks it up automatically or you paste the entity ID into "+ Add device".</p>

<h2 id="alerts">Alerts</h2>
<p>Each alert has: a trigger (alarm, cargo, heli, ch47, crate, chat, etc.), optional server scope, channels (push/email/Discord/webhook), and a cooldown.</p>

<h2 id="extension">Chrome extension</h2>
<p>Install the extension, open Settings, paste your RustBuddy URL and an API token from <em>Account → API tokens</em>. The extension polls for new alerts and pops a desktop notification.</p>

<h2 id="self-host">Self-hosting</h2>
<pre><code>git clone https://github.com/your-org/rustbuddy.git
cd rustbuddy
cp server/.env.example server/.env  # edit secrets
docker compose up -d</code></pre>
<p>Default config uses SQLite — perfect for tribes. For clans we recommend Postgres; swap the DB driver and point <code>DB_URL</code> at it.</p>

<h2 id="api">REST API</h2>
<p>Token in <code>X-API-Token</code> header (or session cookie). Endpoints:</p>
<pre><code>GET  /api/servers
POST /api/servers
GET  /api/devices?server_id=ID
POST /api/devices/:id/toggle
GET  /api/alerts
POST /api/alerts
GET  /api/events
GET  /api/chat/:server_id
POST /api/chat/:server_id</code></pre>
<p>All responses are JSON. Full schema in <a href="https://github.com/your-org/rustbuddy/blob/main/docs/API.md">docs/API.md</a>.</p>

</article>`,
  },
];

const POSTS = [
  {
    slug: 'rust-plus-companion-guide-2025',
    title: 'The complete Rust+ companion guide for 2025',
    description: 'Everything Rust+ can and cannot do, how to pair smart devices reliably, and how to layer automations on top with RustBuddy.',
    date: '2025-04-15', tags: ['guide', 'rust-plus'], author: 'RustBuddy Team',
    body: `
<p>Rust+ is the official mobile companion for the survival game Rust. It exposes a small but powerful API: read your team chat, get the live server map, control smart switches, monitor smart alarms, and check storage monitors. This guide walks through what's actually possible in 2025 — and why a third-party companion like RustBuddy fills the gaps.</p>
<h2>What Rust+ does well</h2>
<ul><li>Push notifications when a Smart Alarm triggers.</li><li>One-tap toggle of Smart Switches.</li><li>A live map with cargo ship, patrol heli, CH47 and crate markers.</li><li>Reading the team chat and basic team status.</li></ul>
<h2>Where the official app falls short</h2>
<ul><li>Single device, no shared dashboard for tribes.</li><li>No history. Once a heli has come and gone, you'll never know it happened.</li><li>No automations. Every alarm is "ding". You can't filter, route or escalate.</li><li>No Discord, email, or webhooks.</li><li>No multi-server overview.</li></ul>
<h2>Pairing workflow</h2>
<p>Two ways to pair: in-game manually, or via FCM. The in-game flow opens a deep link to the phone app and embeds the four values: server IP, port, your Steam ID and a player token. The FCM flow lets a server-side listener intercept that pair message and ingest it automatically. RustBuddy supports both.</p>
<h2>Automations layered on top</h2>
<p>Once your alarms are live in RustBuddy, you can route them. Examples:</p>
<ul><li>Funnel a "Tower South" alarm to a Discord webhook with @here.</li><li>Cooldown so a single raid doesn't spam 30 messages.</li><li>Combine alarms with chat keywords ("raid", "online", "base") to escalate only the real signal.</li></ul>
<h2>Storage monitor inventory tracking</h2>
<p>Storage monitors return inventory snapshots. RustBuddy stores a rolling history so you can answer "did anyone take stones from the airlock TC last hour?" without logging in.</p>
<h2>Where to start</h2>
<p>Sign up at <a href="/app/#/signup">RustBuddy</a>, pair one server, and create your first alert in under 5 minutes.</p>`,
  },
  {
    slug: 'best-raid-alarm-setup-rust-2025',
    title: 'The best raid alarm setup in Rust (2025 meta)',
    description: 'Smart Alarms, Tesla coils, samsites, decoys — the layered system that catches raids early, ranked by signal-to-noise.',
    date: '2025-04-22', tags: ['raid-defense', 'guide'], author: 'RustBuddy Team',
    body: `
<p>You can't stop a 12-hour offline raid. You can absolutely catch a 5-rocket online raid before they're through the airlock. The trick is layering: detect, escalate, deceive.</p>
<h2>Layer 1 — Smart Alarm net</h2>
<p>Place 4–6 Smart Alarms covering each cardinal approach to your base. Connect them through HBHFs that trip on enemy proximity. Pair every one with RustBuddy and route to "push + Discord".</p>
<h2>Layer 2 — Tesla burst</h2>
<p>One alarm per HBHF is too noisy. Use a counter that fires the alarm only if the trigger sustains > 1 second. Every alarm should mean "person".</p>
<h2>Layer 3 — Decoy bases</h2>
<p>Build 1–2 decoy 2x1s 50m from your real base, alarm the door. Most raiders open these first. RustBuddy timestamps the breach so you have a 60–120s head start.</p>
<h2>Routing</h2>
<p>Push to phone is fast but easily missed when you're driving. Always pair with a Discord channel pinned to your home screen. The killer combo: push for first hit, Discord for follow-up, email if 3+ alarms trip in 5 minutes.</p>
<h2>The 60-second checklist</h2>
<ol><li>Alarm 1 trips → RustBuddy pushes you.</li><li>Alarm 2 trips within 60s → Discord posts to clan with @here.</li><li>Alarm 3 trips → escalate email. You should be logging in by alarm 2.</li></ol>`,
  },
  {
    slug: 'rust-smart-switch-automation-ideas',
    title: '12 Rust Smart Switch automations you should steal',
    description: 'From auto-furnace toggles to airlock interlocks, here are 12 RustBuddy-ready automations for tribes that hate doing chores.',
    date: '2025-04-29', tags: ['automation', 'switches'], author: 'RustBuddy Team',
    body: `
<p>Smart Switches are deceptively powerful. Wired through Memory Cells and Counters, they can replace half your "I'll do it later" base chores.</p>
<h2>The list</h2>
<ol>
<li><b>Auto-furnace</b> — Switch toggles your large furnace stack at scheduled hours.</li>
<li><b>Day/Night turret cycler</b> — Auto-on at dusk via Counter+Timer.</li>
<li><b>Loot-room siren</b> — Smart Alarm + Switch combo: any loot-room door opens, the alarm fires and a Tesla pulses for 5s.</li>
<li><b>Airlock interlock</b> — Outer door opens disable inner door, both controlled remotely from your phone.</li>
<li><b>Flood lights only when teammates online</b> — Push the "team online" event into a webhook to Switch logic.</li>
<li><b>Recycler watcher</b> — Storage monitor on the recycler output, switch toggles when it's full.</li>
<li><b>Heli cooker</b> — Switch ignites a furnace stack only when 5+ teammates are online.</li>
<li><b>Decoy "occupied" lights</b> — Random switching of base lights when nobody's home.</li>
<li><b>Rust+ scheduled raid wake-up</b> — Push to phone 10 min before raid window.</li>
<li><b>Emergency shutdown</b> — One toggle kills furnaces, lights and turrets to reduce sound footprint.</li>
<li><b>Fish trap re-bait alert</b> — Storage monitor empties → push.</li>
<li><b>Siren-tied chat</b> — Chat keyword "raid" fires every base siren and pings Discord.</li>
</ol>
<p>All of the above can be wired up in RustBuddy with a free account.</p>`,
  },
  {
    slug: 'self-hosting-rustbuddy-vps',
    title: 'Self-hosting RustBuddy on a $5 VPS — full walkthrough',
    description: 'Step-by-step: provisioning, DNS, Docker Compose, HTTPS via Caddy, automated backups. 30 minutes to a private companion.',
    date: '2025-05-04', tags: ['self-host', 'tutorial'], author: 'RustBuddy Team',
    body: `
<p>Want a fully private Rust+ companion that nobody else operates? Here's the 30-minute setup.</p>
<h2>1. Provision a VPS</h2>
<p>$5 Hetzner / DigitalOcean / Vultr. Ubuntu 22.04, 2GB RAM is plenty for a clan.</p>
<h2>2. Install Docker</h2>
<pre><code>curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER</code></pre>
<h2>3. Clone & configure</h2>
<pre><code>git clone https://github.com/your-org/rustbuddy.git
cd rustbuddy
cp server/.env.example server/.env
nano server/.env  # set JWT_SECRET, SMTP, VAPID keys</code></pre>
<h2>4. HTTPS with Caddy</h2>
<p>Edit <code>Caddyfile</code> and point a DNS A record at your VPS:</p>
<pre><code>rustbuddy.yourdomain.com {
  reverse_proxy rustbuddy:3000
}</code></pre>
<h2>5. Launch</h2>
<pre><code>docker compose up -d</code></pre>
<h2>6. Backups</h2>
<p>SQLite is a single file. A nightly cron is enough:</p>
<pre><code>0 4 * * * sqlite3 /var/lib/rustbuddy/data/rustbuddy.db ".backup /backups/rb-$(date +\\%F).db"</code></pre>
<p>Sync <code>/backups</code> to S3 or rsync.net for off-site safety. That's it — you have a private companion.</p>`,
  },
  {
    slug: 'rust-cargo-ship-timer-2025',
    title: 'How long does the cargo ship stay in 2025? Exact spawn windows',
    description: 'The current Rust cargo ship lifecycle, spawn intervals, dock timer, and how to predict the next one with RustBuddy.',
    date: '2025-05-08', tags: ['rust-meta', 'guide'], author: 'RustBuddy Team',
    body: `
<p>Cargo ship spawn intervals fluctuate slightly between Rust patches. Here are the current numbers (verified across 12 servers in May 2025):</p>
<ul><li>First spawn: <b>50–55 minutes</b> after server wipe.</li><li>Recurring spawn: every <b>50–60 minutes</b>, randomized.</li><li>On-map duration: <b>~50 minutes</b> before despawn.</li><li>Locked crate countdown: <b>15 minutes</b> after hacking, then enforces the standard 4-minute open window.</li></ul>
<h2>Predicting the next spawn</h2>
<p>RustBuddy's event log timestamps every <code>cargo_ship_spawn</code> and <code>cargo_ship_despawn</code>. Hit Events → filter <em>cargo_ship_spawn</em> and the median delta between events is your server's true interval.</p>
<h2>Routing pings</h2>
<p>Set up an alert on <em>cargo ship</em> with a 30-minute cooldown, push + Discord. You'll never miss one again.</p>`,
  },
];

function today() { return new Date().toISOString().slice(0, 10); }

function writePages() {
  for (const p of PAGES) {
    fs.writeFileSync(path.join(ROOT, p.file), layout(p));
  }
}

function writeBlog() {
  const blogDir = path.join(ROOT, 'blog');
  if (!fs.existsSync(blogDir)) fs.mkdirSync(blogDir, { recursive: true });

  // Index
  const items = POSTS.slice().sort((a, b) => b.date.localeCompare(a.date));
  const indexBody = `
    <article class="post">
      <header><h1>RustBuddy Blog</h1><p class="meta">Guides, automations and meta updates for Rust+ players.</p></header>
      <div class="blog-list">
        ${items.map(p => `
          <div class="item">
            <h3><a href="/blog/${p.slug}.html">${escape(p.title)}</a></h3>
            <p>${escape(p.description)}</p>
            <p class="meta"><span class="tag">${p.tags[0] || 'post'}</span> · ${p.date} · ${escape(p.author)}</p>
          </div>`).join('')}
      </div>
    </article>`;
  fs.writeFileSync(path.join(blogDir, 'index.html'), layout({
    title: 'Blog — RustBuddy', canonical: '/blog/',
    description: 'Guides, tutorials and meta updates for Rust+ players, tribes and clans.',
    body: indexBody,
  }));

  for (const p of items) {
    const articleSchema = {
      '@context': 'https://schema.org', '@type': 'BlogPosting',
      headline: p.title, datePublished: p.date,
      author: { '@type': 'Organization', name: 'RustBuddy' },
      description: p.description, mainEntityOfPage: SITE.url + '/blog/' + p.slug + '.html',
      image: SITE.url + '/img/og-image.png',
    };
    const body = `
      <article class="post">
        <header>
          <h1>${escape(p.title)}</h1>
          <p class="meta">${p.date} · ${(p.tags || []).map(t => `<span class="tag">${escape(t)}</span>`).join(' ')} · by ${escape(p.author)}</p>
        </header>
        ${p.body}
        <hr style="border-color:var(--line);margin:30px 0"/>
        <p><a href="/blog/">← All posts</a> · <a href="/app/#/signup" class="btn primary">Try RustBuddy free</a></p>
      </article>`;
    fs.writeFileSync(path.join(blogDir, `${p.slug}.html`), layout({
      title: `${p.title} — RustBuddy Blog`, canonical: `/blog/${p.slug}.html`,
      description: p.description, body, schema: articleSchema,
    }));
  }
}

function writeSitemap() {
  const urls = [
    '/', '/features.html', '/pricing.html', '/download.html',
    '/contact.html', '/privacy.html', '/terms.html', '/security.html',
    '/docs.html', '/blog/',
    ...POSTS.map(p => `/blog/${p.slug}.html`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${SITE.url}${u}</loc><lastmod>${today()}</lastmod></url>`).join('\n')}
</urlset>`;
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml);
}

function writeRobots() {
  const txt = `User-agent: *
Allow: /
Disallow: /app/

Sitemap: ${SITE.url}/sitemap.xml
`;
  fs.writeFileSync(path.join(ROOT, 'robots.txt'), txt);
}

function writeRSS() {
  const items = POSTS.slice().sort((a, b) => b.date.localeCompare(a.date));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>RustBuddy Blog</title>
<link>${SITE.url}/blog/</link>
<description>Guides, tutorials and updates for Rust+ players.</description>
${items.map(p => `<item>
<title>${escape(p.title)}</title>
<link>${SITE.url}/blog/${p.slug}.html</link>
<guid>${SITE.url}/blog/${p.slug}.html</guid>
<pubDate>${new Date(p.date).toUTCString()}</pubDate>
<description>${escape(p.description)}</description>
</item>`).join('\n')}
</channel></rss>`;
  fs.writeFileSync(path.join(ROOT, 'rss.xml'), xml);
}

function writeManifest() {
  const m = {
    name: SITE.name,
    short_name: SITE.name,
    description: SITE.description,
    start_url: '/',
    display: 'browser',
    background_color: '#0e0e10',
    theme_color: '#0e0e10',
    icons: [
      { src: '/img/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/img/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
  fs.writeFileSync(path.join(ROOT, 'site.webmanifest'), JSON.stringify(m, null, 2));
}

writePages();
writeBlog();
writeSitemap();
writeRobots();
writeRSS();
writeManifest();
console.log('marketing build done');
