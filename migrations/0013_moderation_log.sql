-- Admin audit trail (registry Worker, /admin). Forward-only.
--
-- One row per moderation action taken in /admin: who (the Cloudflare Access email), what,
-- on which record and why. It deliberately stores no content of the record acted on
-- (a deleted contact message leaves only its id), so deleting data stays deleting data.
--
-- Apply remotely with `wrangler d1 execute baromontres --remote --yes --file
-- migrations/0013_moderation_log.sql`, never `migrations apply --remote`.

CREATE TABLE IF NOT EXISTS moderation_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  actor_email TEXT    NOT NULL,
  action      TEXT    NOT NULL,   -- e.g. contact.done, contact.delete
  target_type TEXT    NOT NULL,   -- e.g. contact_message
  target_id   TEXT    NOT NULL,
  reason      TEXT
);
CREATE INDEX IF NOT EXISTS idx_moderation_log_created ON moderation_log(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_log_target ON moderation_log(target_type, target_id);
