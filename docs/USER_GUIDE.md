# RustBuddy — User Guide

## Sign up

Go to your RustBuddy URL → click "Start free". Verify your email when the link arrives.

## Pair your first server

1. Click **Servers → + Pair server**.
2. In Rust, press <kbd>Esc → Rust+ → Pair Server</kbd>.
3. The phone deep-link gives you four values: IP, port, your Steam ID, and a **Player Token**. Copy them into the form.
4. Hit Pair. Within ~5 seconds the status pill turns green.

If you'd rather skip step 3 — set up FCM credentials once (Settings → FCM) and any future "Pair Server" press in game lands directly in your account.

## Pair smart devices

Stand next to a Smart Switch / Smart Alarm / Storage Monitor and hold <kbd>USE</kbd>.
Choose **Pair with Rust+**. With FCM enabled, the device appears under **Devices** automatically.
Without FCM, copy the entity ID into **Devices → + Add device**.

## Control devices

- **Switches** flip with the toggle. Bulk-flip from the dashboard.
- **Alarms** show their last trigger and feed into the alert engine.
- **Storage monitors** show contents and capacity.

## Live map

Open **Map**. Markers are polled every 15 seconds and drawn over the server's actual map texture. Cargo, heli, CH47, crates and teammates are rendered with distinct colors (see legend).

## Alerts

**Alerts** is where you put rules. Each rule has:

- **Trigger**: alarm, cargo ship, patrol heli, CH47, crate, chat keyword, server offline, teammate online.
- **Server scope**: any of yours, or a specific one.
- **Channels**: push (browser/phone), email, Discord webhook, generic webhook.
- **Cooldown**: minimum seconds between fires for the same rule.
- **Conditions**: e.g. for chat triggers, comma-separated keywords.

Hit "Test" on any alert to send a sample to all channels.

## Team chat

The **Chat** view shows live team chat for the selected server. Type to send a message back into the game (max 280 chars).

## Browser push

Settings → "Enable push on this device". Accept the browser prompt. You'll then receive an OS-level notification whenever any of your alerts fire, even if the dashboard is closed.

## Chrome extension

Install RustBuddy from the Chrome Web Store. In Settings, paste your RustBuddy URL and an API token (Settings → API tokens → Create token). The extension polls in the background and pops desktop notifications.

## Plans & billing

Free is forever — 2 servers, 10 devices, 5 alerts. Upgrade in **Settings → Plan**. We bill via Stripe; manage subscription from the same page.

## Privacy & security

- Your Rust+ player tokens never leave our DB.
- Your Steam credentials are never asked for.
- Sessions are HttpOnly cookies. API tokens are SHA-256 hashed.
- Delete your data any time in Settings → Danger zone.
