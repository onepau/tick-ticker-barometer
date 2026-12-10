-- Reader comments on reference price pages (registry Worker, /discuss/* and /admin/comments). Forward-only.
--
-- Pre-moderated: a comment is public only while status = 'approved'. Plain text, 2 to
-- 2,000 characters, at most one URL (enforced in code). Deleting a comment wipes the body.
-- Three distinct unresolved reports send an approved comment back to 'pending'.
-- Account deletion deletes the reader's comments and reports. Rejected comments and
-- IP hashes are kept 90 days at most (a purge job is a later unit's concern).
--
-- Apply remotely with `wrangler d1 execute baromontres --remote --yes --file
-- migrations/0015_comments.sql` (never `migrations apply --remote`).

CREATE TABLE IF NOT EXISTS comments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reference_id INTEGER NOT NULL REFERENCES watch_references(id) ON DELETE CASCADE,
  body         TEXT    NOT NULL,                 -- '' once deleted
  status       TEXT    NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'approved', 'rejected', 'deleted')),
  reject_reason TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  edited_at    TEXT,
  moderated_by TEXT,                             -- Access email of the admin
  moderated_at TEXT,
  ai_score     REAL,                             -- NULL = unscored (later unit)
  ip_hash      TEXT                              -- salted hash, cleared after 90 days
);
CREATE INDEX IF NOT EXISTS idx_comments_ref_status ON comments(reference_id, status, id);
CREATE INDEX IF NOT EXISTS idx_comments_user ON comments(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_status ON comments(status, id);

CREATE TABLE IF NOT EXISTS comment_reports (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  comment_id  INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason      TEXT,                              -- optional, at most 200 characters
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,                              -- set when an admin decides, or the comment is edited
  UNIQUE (comment_id, reporter_id)               -- one report per reader per comment, ever
);
CREATE INDEX IF NOT EXISTS idx_comment_reports_open ON comment_reports(comment_id, resolved_at);
