-- RustBuddy database schema (SQLite)

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  steam_id TEXT,
  plan TEXT NOT NULL DEFAULT 'free',           -- free | pro | elite
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0,
  email_verify_token TEXT,
  password_reset_token TEXT,
  password_reset_expires INTEGER,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent TEXT,
  ip TEXT,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);

-- A "server" represents a paired Rust server connection
CREATE TABLE IF NOT EXISTS servers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  ip TEXT NOT NULL,
  port INTEGER NOT NULL,
  player_id TEXT NOT NULL,                     -- Steam ID (encoded in pairing)
  player_token TEXT NOT NULL,                  -- token from FCM pairing
  use_facepunch_proxy INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_connected_at INTEGER,
  last_seen_online INTEGER,
  status TEXT NOT NULL DEFAULT 'disconnected',  -- connected | connecting | disconnected | error
  status_detail TEXT,
  map_image BLOB,                               -- cached map jpeg
  map_width INTEGER,
  map_height INTEGER,
  map_size INTEGER,
  map_oceanmargin INTEGER,
  map_seed INTEGER,
  map_salt INTEGER,
  map_monuments TEXT,                           -- JSON
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);
CREATE INDEX IF NOT EXISTS idx_servers_user ON servers(user_id);

-- Smart Devices on each server (switches, alarms, storage monitors)
CREATE TABLE IF NOT EXISTS devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  entity_id TEXT NOT NULL,
  type TEXT NOT NULL,                          -- switch | alarm | storage_monitor
  name TEXT NOT NULL,
  icon TEXT,
  group_name TEXT,
  state INTEGER NOT NULL DEFAULT 0,            -- 0/1 for switches, alarm, storage
  capacity INTEGER,
  has_protection INTEGER,
  protection_expiry INTEGER,
  contents_json TEXT,                          -- last known contents for storage monitors
  metadata_json TEXT,
  paired_at INTEGER NOT NULL DEFAULT (strftime('%s','now')),
  last_changed_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_devices_server_entity ON devices(server_id, entity_id);
CREATE INDEX IF NOT EXISTS idx_devices_type ON devices(type);

-- Triggers / automations the user has set up against alarms or events
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  server_id INTEGER REFERENCES servers(id) ON DELETE CASCADE,
  device_id INTEGER REFERENCES devices(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                          -- alarm | cargo | heli | ch47 | bradley | crate | player_online | player_dead | low_storage | server_offline
  name TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  conditions_json TEXT,                        -- JSON describing conditions
  channels_json TEXT NOT NULL,                 -- ["push","email","discord","webhook"]
  cooldown_seconds INTEGER NOT NULL DEFAULT 60,
  last_fired_at INTEGER,
  fire_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);
CREATE INDEX IF NOT EXISTS idx_alerts_user ON alerts(user_id);
CREATE INDEX IF NOT EXISTS idx_alerts_server ON alerts(server_id);

-- Game events captured from each server (for history/timeline)
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                          -- cargo_spawn|cargo_despawn|heli_spawn|heli_dead|ch47|patrol|crate|locked_crate|alarm|chat|team_change|...
  payload_json TEXT,
  occurred_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);
CREATE INDEX IF NOT EXISTS idx_events_server_time ON events(server_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_kind ON events(kind);

-- Team chat history
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  steam_id TEXT NOT NULL,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  color TEXT,
  occurred_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);
CREATE INDEX IF NOT EXISTS idx_chat_server_time ON chat_messages(server_id, occurred_at DESC);

-- Web Push subscriptions
CREATE TABLE IF NOT EXISTS push_subs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT UNIQUE NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);
CREATE INDEX IF NOT EXISTS idx_push_user ON push_subs(user_id);

-- API tokens for the Chrome extension and 3rd-party use
CREATE TABLE IF NOT EXISTS api_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  scopes TEXT NOT NULL DEFAULT 'read,write',
  last_used_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);
CREATE INDEX IF NOT EXISTS idx_tokens_user ON api_tokens(user_id);

-- Notification log (audit + dedupe)
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  server_id INTEGER REFERENCES servers(id) ON DELETE CASCADE,
  alert_id INTEGER REFERENCES alerts(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  url TEXT,
  channels TEXT,
  delivered INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);
CREATE INDEX IF NOT EXISTS idx_notif_user_time ON notifications(user_id, created_at DESC);

-- Pending FCM pairings (per-user listener registration)
CREATE TABLE IF NOT EXISTS fcm_credentials (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  credentials_json TEXT NOT NULL,
  expo_push_token TEXT,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);

-- Map markers cache (vendors, cargo location, etc.)
CREATE TABLE IF NOT EXISTS map_markers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  marker_id TEXT NOT NULL,
  type INTEGER NOT NULL,
  x REAL,
  y REAL,
  rotation REAL,
  steam_id TEXT,
  name TEXT,
  payload_json TEXT,
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_markers_server_marker ON map_markers(server_id, marker_id);
