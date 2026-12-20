-- 0020: a brand's Instagram account.
--
-- instagram holds the bare handle, lower-case, without '@' or the instagram.com URL
-- (e.g. 'seltenwatch'). NULL = not known. One handle belongs to one brand at most.
-- Additive only (new nullable column plus index); safe to run on the live database. Apply with
--   wrangler d1 execute baromontres --remote --yes --file migrations/0020_brand_instagram.sql

ALTER TABLE brands ADD COLUMN instagram TEXT
  CHECK (instagram IS NULL OR (instagram = lower(instagram)
    AND length(instagram) BETWEEN 1 AND 30
    AND instagram NOT GLOB '*[^a-z0-9._]*'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_brands_instagram ON brands(instagram) WHERE instagram IS NOT NULL;
