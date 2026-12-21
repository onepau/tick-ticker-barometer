-- Clean-up after the capture review of 21 Dec 2026 (runs 86-87). Snapshots are
-- append-only, so bad prices are flagged (an unresolved flag keeps a snapshot out of
-- every public figure: view price_snapshots_countable) rather than changed.
-- Idempotent. Apply with
--   wrangler d1 execute baromontres --remote --yes --file apps/prices/seed/capture_review_2026-12-21.sql

-- Movado run 87: captured from the US store (movado.com/us/en) but saved as CH. The
-- shop converted the dollar prices into francs ($750.00 shown as CHF 625.00), so these
-- are not Swiss list prices.
INSERT OR IGNORE INTO price_review_flags (snapshot_id, run_id, kind, detail, created_at)
SELECT id, run_id, 'currency_mismatch',
       'US store prices converted to CHF by the shop, saved under CH; not a list price',
       datetime('now')
  FROM price_snapshots WHERE run_id = 87;
