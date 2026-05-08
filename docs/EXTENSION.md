# RustBuddy Chrome Extension

Manifest V3 extension that talks to a RustBuddy backend using an API token.

## Files

- `manifest.json` — MV3 manifest, permissions: `storage`, `alarms`, `notifications`.
- `popup.{html,js,css}` — toolbar UI: device toggles, map, chat, events.
- `options.{html,js}` — connection settings: server URL + API token + poll interval.
- `background.js` — service worker: polls `/api/alerts/notifications` and pops desktop alerts on new entries.
- `icons/` — extension icons (16/32/48/128).

## Local development

1. Run RustBuddy locally (`make dev`).
2. Create an API token at `/app/#/settings`.
3. In Chrome → `chrome://extensions` → enable Developer mode → "Load unpacked" → select the `extension/` directory.
4. Click the toolbar icon → "Open settings" → paste your dev URL (`http://localhost:3000`) and the API token. Hit Test connection.

## Publishing

1. Set proper icons (replace placeholders in `icons/`).
2. Bump `version` in `manifest.json`.
3. Zip the `extension/` directory contents (NOT the parent folder).
4. Upload to the Chrome Web Store dashboard.

## Permissions justification (for store review)

- `storage` — store user-supplied server URL and API token.
- `alarms` — schedule periodic background polling without keeping the popup open.
- `notifications` — show OS notifications when an alert fires.
- `host_permissions: ["http://*/*", "https://*/*"]` — to allow connection to the user's self-hosted RustBuddy instance, regardless of domain.

## Architecture

```
+-----------+   poll every 60s    +-----------------+
|  bg/sw    | ------------------> | RustBuddy API   |
|           | <------------------ | /api/alerts/... |
+-----------+   notification list +-----------------+
      |
      v
chrome.notifications.create()  -- desktop popup
```

## Security

- The token is `rb_<48 hex chars>` and can be revoked at any time from RustBuddy Settings.
- Tokens are scoped per-user and have full read/write to that user's account.
- Token storage uses `chrome.storage.sync`, which is encrypted at rest by Chrome.
- All requests use HTTPS in production and add `X-API-Token`.
