-- Clean-up after the capture review of 20 Dec 2026 (runs 69-85). Snapshots are
-- append-only, so bad prices are flagged (an unresolved flag keeps a snapshot out of
-- every public figure: view price_snapshots_countable) rather than changed.
-- Idempotent. Apply with
--   wrangler d1 execute baromontres --remote --yes --file apps/prices/seed/capture_review_2026-12-20.sql

-- 1. Prices converted for the visitor by the shop, not list prices:
--    Chaumet 69, Shinola 78, Wolbrook 81-82, Yema 83-84 (Shopify Markets), Hanhart 74 (WOOCS).
INSERT OR IGNORE INTO price_review_flags (snapshot_id, run_id, kind, detail, created_at)
SELECT id, run_id, 'currency_mismatch',
       CASE run_id WHEN 74 THEN 'converted by the shop currency switcher (EUR to CHF)'
                   ELSE 'converted by Shopify Markets, not a list price' END,
       datetime('now')
  FROM price_snapshots WHERE run_id IN (69, 74, 78, 81, 82, 83, 84);

-- 2. Squale run 79 came from longislandwatch.com, a retailer confirmed as Squale's own
--    site by mistake: flag its prices and forget the host.
INSERT OR IGNORE INTO price_review_flags (snapshot_id, run_id, kind, detail, created_at)
SELECT id, run_id, 'retailer_unconfirmed', 'longislandwatch.com is a retailer, not Squale''s own site', datetime('now')
  FROM price_snapshots WHERE run_id = 79;
DELETE FROM brand_capture_hosts WHERE host = 'longislandwatch.com';

-- 3. Not watches: Hanhart accessories (cap, cup, leather case, writing board, book) and
--    Mondaine wall, table and magnet clocks. Pocket watches stay.
UPDATE watch_references
   SET active = 0,
       notes = COALESCE(notes || ' | ', '') || 'left out 20 Dec 2026: accessory, not a watch',
       updated_at = datetime('now')
 WHERE id IN (1107, 1108, 1109, 1110, 1185, 1186) AND active = 1
   AND brand_id = (SELECT id FROM brands WHERE slug = 'hanhart');

UPDATE watch_references
   SET active = 0,
       notes = COALESCE(notes || ' | ', '') || 'left out 20 Dec 2026: clock, not a watch',
       updated_at = datetime('now')
 WHERE id IN (1189, 1190, 1198, 1199, 1207, 1208, 1209, 1210, 1211, 1212, 1213) AND active = 1
   AND brand_id = (SELECT id FROM brands WHERE slug = 'mondaine');

-- 4. NOMOS references saved from the link (33-123) instead of the card's own
--    "Ref. 122 / 123": renamed to the number the reader now takes, so the next capture
--    matches them. Skipped if that code already exists.
UPDATE watch_references SET ref_code = '123', slug = 'nomos-glashutte/123', updated_at = datetime('now')
 WHERE ref_code = '33-123' AND brand_id = (SELECT id FROM brands WHERE slug = 'nomos-glashutte')
   AND NOT EXISTS (SELECT 1 FROM watch_references o WHERE o.brand_id = watch_references.brand_id AND (o.ref_code = '123' OR o.slug = 'nomos-glashutte/123'));
UPDATE watch_references SET ref_code = '165', slug = 'nomos-glashutte/165', updated_at = datetime('now')
 WHERE ref_code = '38-165' AND brand_id = (SELECT id FROM brands WHERE slug = 'nomos-glashutte')
   AND NOT EXISTS (SELECT 1 FROM watch_references o WHERE o.brand_id = watch_references.brand_id AND (o.ref_code = '165' OR o.slug = 'nomos-glashutte/165'));
UPDATE watch_references SET ref_code = '244', slug = 'nomos-glashutte/244', updated_at = datetime('now')
 WHERE ref_code = '33-244' AND brand_id = (SELECT id FROM brands WHERE slug = 'nomos-glashutte')
   AND NOT EXISTS (SELECT 1 FROM watch_references o WHERE o.brand_id = watch_references.brand_id AND (o.ref_code = '244' OR o.slug = 'nomos-glashutte/244'));
UPDATE watch_references SET ref_code = '235', slug = 'nomos-glashutte/235', updated_at = datetime('now')
 WHERE ref_code = '38-235' AND brand_id = (SELECT id FROM brands WHERE slug = 'nomos-glashutte')
   AND NOT EXISTS (SELECT 1 FROM watch_references o WHERE o.brand_id = watch_references.brand_id AND (o.ref_code = '235' OR o.slug = 'nomos-glashutte/235'));
UPDATE watch_references SET ref_code = '384', slug = 'nomos-glashutte/384', updated_at = datetime('now')
 WHERE ref_code = '38-384' AND brand_id = (SELECT id FROM brands WHERE slug = 'nomos-glashutte')
   AND NOT EXISTS (SELECT 1 FROM watch_references o WHERE o.brand_id = watch_references.brand_id AND (o.ref_code = '384' OR o.slug = 'nomos-glashutte/384'));
UPDATE watch_references SET ref_code = '735', slug = 'nomos-glashutte/735', updated_at = datetime('now')
 WHERE ref_code = '38-735' AND brand_id = (SELECT id FROM brands WHERE slug = 'nomos-glashutte')
   AND NOT EXISTS (SELECT 1 FROM watch_references o WHERE o.brand_id = watch_references.brand_id AND (o.ref_code = '735' OR o.slug = 'nomos-glashutte/735'));
