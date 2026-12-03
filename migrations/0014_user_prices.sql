-- Reader-reported prices (registry Worker, /contribute/price). Forward-only.
--
-- Pre-moderated: a row is `pending` until Paul approves it in /admin/prices. Approved rows
-- appear only in the "Reported by readers" section of a reference price page and never in
-- price_snapshots, charts, the yearly report, feeds, JSON-LD, the sitemap or llms.txt.
--
-- brand_id / reference_id are set when the reader's text matched the registry or when the
-- admin attached them (edit-match); the *_text columns keep what the reader typed.
-- A row whose reference_id is NULL is visible in /admin only.
--
-- Account deletion: approved rows are anonymised (user_id and ip_hash set to NULL, shown as
-- "a reader"); pending, rejected and withdrawn rows are deleted.
--
-- spam_flags and ai_score are filled by the later spam unit; NULL means "unscored".
--
-- Apply remotely with `wrangler d1 execute baromontres --remote --yes --file
-- migrations/0014_user_prices.sql` (never `migrations apply --remote`).

CREATE TABLE IF NOT EXISTS user_prices (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER REFERENCES users(id),       -- NULL once anonymised
  brand_id      INTEGER REFERENCES brands(id),
  brand_text    TEXT,
  reference_id  INTEGER REFERENCES watch_references(id),
  reference_text TEXT,
  model_text    TEXT,
  amount_minor  INTEGER NOT NULL CHECK (amount_minor BETWEEN 100 AND 1000000000),
  currency      TEXT    NOT NULL CHECK (currency IN ('CHF', 'EUR', 'GBP', 'USD')),
  market        TEXT    CHECK (market IS NULL OR market IN ('CH', 'FR', 'UK', 'US')),
  source_url    TEXT,
  source_text   TEXT,
  seen_on       TEXT    NOT NULL,                   -- YYYY-MM-DD, the day the reader saw the price
  status        TEXT    NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
  reject_reason TEXT,
  spam_flags    TEXT,
  ai_score      REAL,
  moderated_by  TEXT,
  moderated_at  TEXT,
  ip_hash       TEXT,                               -- cleared after 90 days
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK (source_url IS NOT NULL OR source_text IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_user_prices_status  ON user_prices(status, created_at);
CREATE INDEX IF NOT EXISTS idx_user_prices_ref     ON user_prices(reference_id, status, seen_on);
CREATE INDEX IF NOT EXISTS idx_user_prices_user    ON user_prices(user_id, created_at);
