-- 0019: brand sites the price bookmarklet may capture from, confirmed by a person.
--
-- A capture is accepted only on a brand's own site. The host is resolved to a brand from,
-- in order, MANUAL_HOSTS (apps/prices/src/capture.ts), this table, then brands.website.
-- A site that matches none is refused with 409 unknown_site; Paul confirms once on the
-- /capture page ("this is the brand's own official site, not a retailer") and the host is
-- stored here, so the next capture is direct. Retailer hosts (price_sources.source
-- 'retailer:<host>') are never accepted, confirmed or not.
--
-- host is stored lower-case without a leading 'www.' (the code strips it before lookup).
-- Additive only (new table); safe to run on the live database. Apply with
--   wrangler d1 execute baromontres --remote --yes --file migrations/0019_brand_capture_hosts.sql

CREATE TABLE IF NOT EXISTS brand_capture_hosts (
  host         TEXT PRIMARY KEY CHECK (host = lower(host) AND host NOT GLOB 'www.*'),
  brand_id     INTEGER NOT NULL REFERENCES brands(id),
  confirmed_at TEXT NOT NULL,
  note         TEXT
);

CREATE INDEX IF NOT EXISTS idx_brand_capture_hosts_brand ON brand_capture_hosts(brand_id);
