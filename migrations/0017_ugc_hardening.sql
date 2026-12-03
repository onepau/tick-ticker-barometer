-- Spam and abuse hardening for reader content (U6). Forward-only.
--
-- * comments gets spam_flags (user_prices already has it, from 0014); both tables get ai_label.
--   spam_flags is a comma-separated list of flag names ("links,new-account"); NULL = none.
--   ai_score / ai_label are filled by Workers AI triage; NULL = "unscored". Neither ever
--   approves or rejects anything: they only order the admin queues.
-- * ai_usage: a daily neuron estimate so scoring stops before the free allowance (10,000/day).
-- * users.notify_decisions: opt-in email when a contribution is approved or rejected.
-- * mail_log.kind may now be 'notice'. SQLite cannot alter a CHECK, so the table is rebuilt.
--   Notices are logged with to_hash = ip_hash = '-', so they count against the global daily
--   cap but never against a reader's own sign-in limits.
--
-- Tunable spam settings live in site_text (all optional; built-in defaults apply when absent):
--   spam-blocklist     one domain per line: links to these (and subdomains) are flagged
--   spam-shorteners    one domain per line: URL shorteners, flagged
--   spam-thresholds    "name=value" lines: link-flag-at (2), repeat-run (8), caps-ratio (0.7),
--                      caps-min-letters (12), new-account-hours (24)
-- Lines starting with # are ignored. Example:
--   wrangler d1 execute baromontres --remote --command \
--     "INSERT INTO site_text (key, body) VALUES ('spam-blocklist', 'bad.example' || char(10) || 'worse.example')"
--
-- Apply remotely with `wrangler d1 execute baromontres --remote --yes --file
-- migrations/0017_ugc_hardening.sql` (never `migrations apply --remote`), before deploying
-- the Worker version that reads these columns.

ALTER TABLE comments ADD COLUMN spam_flags TEXT;
ALTER TABLE comments ADD COLUMN ai_label TEXT;
ALTER TABLE user_prices ADD COLUMN ai_label TEXT;
ALTER TABLE users ADD COLUMN notify_decisions INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS ai_usage (
  day     TEXT PRIMARY KEY,                 -- UTC date, YYYY-MM-DD
  neurons INTEGER NOT NULL DEFAULT 0,       -- estimated, see src/ugc/ai.ts
  calls   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE mail_log_new (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT    NOT NULL CHECK (kind IN ('register', 'login', 'notice')),
  to_hash    TEXT    NOT NULL,
  ip_hash    TEXT    NOT NULL,
  sent       INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
INSERT INTO mail_log_new (id, kind, to_hash, ip_hash, sent, created_at) SELECT id, kind, to_hash, ip_hash, sent, created_at FROM mail_log;
DROP TABLE mail_log;
ALTER TABLE mail_log_new RENAME TO mail_log;
CREATE INDEX IF NOT EXISTS idx_mail_log_to ON mail_log(to_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_mail_log_ip ON mail_log(ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_mail_log_created ON mail_log(created_at);

-- Clean-up and queue ordering.
CREATE INDEX IF NOT EXISTS idx_user_prices_ip ON user_prices(ip_hash, created_at) WHERE ip_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_comments_ip ON comments(created_at) WHERE ip_hash IS NOT NULL;
