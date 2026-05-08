# RustBuddy REST API

Base URL: `https://your-rustbuddy.tld`

Authentication options:
- **Session cookie** (`rb_token`): set after login from `/api/auth/login`.
- **API token**: send `X-API-Token: rb_xxx` header. Manage tokens in Settings.

All responses are JSON. Errors follow `{ "error": "code", "message": "..." }`.

## Auth

| Method | Path                    | Body                                            | Notes |
|-------:|-------------------------|-------------------------------------------------|-------|
| POST   | /api/auth/signup        | `{ email, password, display_name? }`            |       |
| POST   | /api/auth/login         | `{ email, password }`                           |       |
| POST   | /api/auth/logout        | —                                               |       |
| GET    | /api/auth/me            | —                                               |       |
| GET    | /api/auth/verify        | `?token=`                                       |       |
| POST   | /api/auth/forgot        | `{ email }`                                     |       |
| POST   | /api/auth/reset         | `{ token, password }`                           |       |

## Users

| Method | Path                          | Body                                                            |
|-------:|-------------------------------|-----------------------------------------------------------------|
| GET    | /api/users/me                 | —                                                               |
| PATCH  | /api/users/me                 | `{ display_name?, steam_id?, password?, current_password? }`    |
| DELETE | /api/users/me                 | —                                                               |
| POST   | /api/users/push/subscribe     | PushSubscription `{ endpoint, keys: { p256dh, auth } }`         |
| DELETE | /api/users/push/subscribe     | `{ endpoint }`                                                  |
| GET    | /api/users/tokens             | —                                                               |
| POST   | /api/users/tokens             | `{ name }` → `{ token }` (shown once)                           |
| DELETE | /api/users/tokens/:id         | —                                                               |
| PUT    | /api/users/fcm                | FCM credentials JSON                                            |
| DELETE | /api/users/fcm                | —                                                               |

## Servers

| Method | Path                              | Body                                                                                  |
|-------:|-----------------------------------|---------------------------------------------------------------------------------------|
| GET    | /api/servers                      | —                                                                                     |
| POST   | /api/servers                      | `{ name, ip, port, player_id, player_token, use_facepunch_proxy? }`                   |
| GET    | /api/servers/:id                  | —                                                                                     |
| PATCH  | /api/servers/:id                  | `{ name?, enabled?, use_facepunch_proxy? }`                                            |
| DELETE | /api/servers/:id                  | —                                                                                     |
| POST   | /api/servers/:id/refresh-map      | downloads & caches map texture and monuments                                           |
| GET    | /api/servers/:id/map.jpg          | server map JPEG (auth required)                                                        |
| GET    | /api/servers/:id/markers          | live cached markers                                                                    |
| GET    | /api/servers/:id/info             | live `info`/`time`/`team` from the Rust+ socket                                        |
| POST   | /api/servers/:id/reconnect        | force a reconnect                                                                      |

## Devices

| Method | Path                              | Body                                                              |
|-------:|-----------------------------------|-------------------------------------------------------------------|
| GET    | /api/devices?server_id=ID         | —                                                                 |
| POST   | /api/devices                      | `{ server_id, entity_id, type, name, icon?, group_name? }`        |
| PATCH  | /api/devices/:id                  | `{ name?, icon?, group_name? }`                                   |
| DELETE | /api/devices/:id                  | —                                                                 |
| POST   | /api/devices/:id/toggle           | `{ value: true|false }` (switches only)                           |
| POST   | /api/devices/:id/refresh          | refresh state from the live server                                |

## Alerts

| Method | Path                              | Body                                                                                      |
|-------:|-----------------------------------|-------------------------------------------------------------------------------------------|
| GET    | /api/alerts                       | —                                                                                         |
| POST   | /api/alerts                       | `{ name, kind, server_id?, device_id?, conditions?, channels[], cooldown_seconds, enabled? }` |
| PATCH  | /api/alerts/:id                   | partial of the above                                                                      |
| DELETE | /api/alerts/:id                   | —                                                                                         |
| POST   | /api/alerts/:id/test              | sends a test notification to the configured channels                                       |
| GET    | /api/alerts/notifications         | recent dispatches                                                                          |

Allowed `kind`: `alarm`, `cargo_ship`, `patrol_helicopter`, `ch47`, `crate`, `chat`, `player_online`, `server_offline`, `low_storage`, plus aliases `heli`, `cargo`.

Allowed `channels`: `push`, `email`, `discord`, `webhook`.

## Events

| Method | Path                    | Query                              |
|-------:|-------------------------|------------------------------------|
| GET    | /api/events             | `?server_id=ID&kind=K&limit=N`     |

## Chat

| Method | Path                    | Body / Query                      |
|-------:|-------------------------|-----------------------------------|
| GET    | /api/chat/:server_id    | `?limit=N&before=epoch`           |
| POST   | /api/chat/:server_id    | `{ message }`                     |

## Billing

| Method | Path                    | Body                                |
|-------:|-------------------------|-------------------------------------|
| GET    | /api/billing/plans      | —                                   |
| POST   | /api/billing/checkout   | `{ plan: "pro"|"elite" }`           |
| POST   | /api/billing/portal     | —                                   |
| POST   | /api/billing/webhook    | Stripe-signed webhook payload       |

## WebSocket

`wss://your.tld/ws?token=YOUR_JWT`

Server pushes JSON frames:
- `{ "type": "hello", "user": {...} }` on connect
- `{ "type": "event", "data": { kind, serverId, ... } }` on every game event
- `{ "type": "alert", "data": { alertId, title, body, kind } }` on rule fire
- `{ "type": "pong", "t": 123 }` in response to client `{type:"ping"}`
