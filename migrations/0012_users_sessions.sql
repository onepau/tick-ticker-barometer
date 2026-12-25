-- Reader accounts (registry Worker, /auth/* and /account*). Forward-only.
--
-- Passwordless: a user signs in with a single-use emailed link. Registration is a
-- double opt-in: the account stays `pending` until the first link is confirmed.
-- Nothing secret is stored in clear: login tokens and session ids are SHA-256 hashes
-- of random values; the IP address is only ever a salted hash, and IP hashes are
-- cleared after 90 days. Pending accounts are purged after 7 days.
--
-- Times: `users` uses datetime('now') text like the other tables; the auth tables use
-- unix seconds so expiry arithmetic is plain integer comparison.
--
-- Apply remotely with `wrangler d1 execute baromontres --remote --yes --file
-- migrations/0012_users_sessions.sql` (never `migrations apply --remote`).

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT UNIQUE COLLATE NOCASE,      -- NULL once the account is deleted
  display_name  TEXT NOT NULL,                   -- public; unique among live accounts
  status        TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'active', 'suspended', 'banned', 'deleted')),
  terms_version TEXT,                            -- version of /terms accepted at registration
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  confirmed_at  TEXT,
  last_login_at TEXT,
  ip_hash       TEXT                             -- cleared after 90 days
);
-- Partial: "Deleted reader" may appear on any number of deleted accounts.
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_display_name
  ON users(display_name COLLATE NOCASE) WHERE status <> 'deleted';
CREATE INDEX IF NOT EXISTS idx_users_status_created ON users(status, created_at);

CREATE TABLE IF NOT EXISTS login_tokens (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT    NOT NULL UNIQUE,            -- SHA-256 of the emailed token
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    TEXT    NOT NULL CHECK (purpose IN ('register', 'login')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,                   -- 15 minutes after creation
  used_at    INTEGER,                            -- set by the atomic confirm UPDATE
  ip_hash    TEXT
);
CREATE INDEX IF NOT EXISTS idx_login_tokens_user ON login_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_login_tokens_expires ON login_tokens(expires_at);

CREATE TABLE IF NOT EXISTS sessions (
  id           TEXT    PRIMARY KEY,              -- SHA-256 of the cookie value
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   INTEGER NOT NULL,                 -- of this row (rotation makes a new row)
  issued_at    INTEGER NOT NULL,                 -- of the sign-in; carried across rotations
  last_seen_at INTEGER NOT NULL,                 -- written at most once an hour
  expires_at   INTEGER NOT NULL,                 -- absolute expiry, issued_at + 90 days
  rotated_from TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- One row per register or sign-in request, whether or not an email was sent, so the
-- limits behave the same for known and unknown addresses. `sent` rows enforce the
-- daily send cap. Rows older than two days are deleted.
CREATE TABLE IF NOT EXISTS mail_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT    NOT NULL CHECK (kind IN ('register', 'login')),
  to_hash    TEXT    NOT NULL,                   -- SHA-256 of the lower-cased address + salt
  ip_hash    TEXT    NOT NULL,
  sent       INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mail_log_to ON mail_log(to_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_mail_log_ip ON mail_log(ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_mail_log_created ON mail_log(created_at);
