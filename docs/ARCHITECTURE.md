# RustBuddy Architecture

## High-level

```
                 ┌──────────────┐         ┌─────────────┐
  Chrome ext ───▶│              │◀────────│ Web SPA      │
  /app/ users  ─▶│  Express API │◀── WS ──│ Service worker│
                 │  + WS server │         └─────────────┘
                 │              │
                 │              │◀── outbound socket ──▶ Rust+ companion
                 │              │                         (per-server)
                 │   SQLite     │◀── outbound FCM ─────▶ Firebase / Expo
                 └──────────────┘                         (pair notifications)
                       │
                       └─▶ Email (SMTP) / Discord webhook / Web Push (VAPID) / Stripe
```

## Process model

A single Node.js process owns:

1. The HTTP API (Express).
2. A WebSocket fanout server (`server/src/ws.js`) — one connection per dashboard.
3. A `RustManager` (`server/src/rust/manager.js`) — owns one `RustClient` per active server. Each client wraps `@liamcottle/rustplus.js`, holds the persistent socket, polls map markers every 15s, and emits structured events.
4. (Optional) FCM listeners — one per user with credentials uploaded — which auto-register paired servers and devices when the in-game pair button is pressed.

## Data model

SQLite via `better-sqlite3` (synchronous; faster than `sqlite3` for this workload). Tables:

- `users`, `sessions`, `api_tokens`, `push_subs`, `fcm_credentials`
- `servers` (one paired Rust server), `devices` (smart switches/alarms/storage)
- `alerts` (rules), `notifications` (audit log)
- `events` (game timeline), `chat_messages` (team chat history)
- `map_markers` (cached marker positions)

Single-writer SQLite is fine up to a few hundred active servers per process. For SaaS scale, swap in Postgres in `server/src/db/index.js`.

## Event flow

1. `RustClient` receives a `message` from rustplus.js.
2. Manager parses broadcasts (`entityChanged`, `teamMessage`, `teamChanged`).
3. Persists state diffs (devices/chat).
4. Emits an `event` through the manager EventEmitter.
5. `ws.js` broadcasts the event to that user's connected dashboard sockets.
6. Manager also evaluates alert rules; matches dispatch to push / email / Discord and write to `notifications`.

## Map polling

Every `MAP_POLL_INTERVAL_MS` (default 15s) per connected server:
- `getMapMarkers()` returns the current set.
- We diff against the previous snapshot to derive `*_spawn` / `*_despawn` events.
- New markers → upsert into `map_markers` and append to `events`.
- Despawned markers → delete from `map_markers` and append a despawn event.

This is how cargo/heli/CH47 timelines come alive without any manual scraping.

## Auth

- Email + bcrypt password (cost 12).
- Sessions are server-side rows + JWT-signed session ID in an HttpOnly cookie.
- API tokens are SHA-256 hashed at rest, plaintext shown once.
- Stripe handles billing; webhook updates the user's `plan` column.

## Frontend

A vanilla ES-module SPA — no framework, no build step. Routing via hash. Each "view" is a function that takes `(rootEl, ctx)` and renders into it; the shell rerenders on `hashchange`. Total JS is ~30KB unminified, fits inside the service worker cache trivially. Service worker handles offline shell + Web Push.

## Chrome extension

Pure MV3. The popup queries the same REST API used by the SPA. The background service worker sets a `chrome.alarms` schedule (default 60s) to GET `/api/alerts/notifications` and pop OS notifications for any new ones since `lastSeen`.

## Deployment

```
[ Internet ]
      │
   :443
      ▼
   ┌──────┐  reverse proxy (Caddy with auto-TLS)
   │Caddy │  also handles static asset gzip + HSTS headers
   └───┬──┘
       │ :3000
   ┌───▼───────────────────────────┐
   │ rustbuddy container           │
   │  - Express                    │
   │  - WebSocket                  │
   │  - rustplus.js sockets        │
   │  - SQLite WAL on volume       │
   └───────────────────────────────┘
              │
       Volume rb-data: rustbuddy.db, WAL, SHM
```
