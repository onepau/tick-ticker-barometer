-- Optional photo on a reader-reported price (U5). Forward-only, both columns nullable.
--
-- The image lives in the R2 bucket `tick-ticker-ugc` under `p/<128-bit hex>` (binding UGC);
-- photo_key is that object key and photo_type the MIME type sniffed from the bytes
-- (image/jpeg, image/png or image/webp). One photo per price. Metadata is stripped before
-- the object is stored. The object is deleted when the price is rejected or withdrawn and
-- when the reader's account is deleted (approved prices stay, anonymised, without photo).
--
-- Apply remotely with `wrangler d1 execute baromontres --remote --yes --file
-- migrations/0016_user_price_photo.sql` (never `migrations apply --remote`), before deploying
-- the Worker version that reads these columns.

ALTER TABLE user_prices ADD COLUMN photo_key  TEXT;
ALTER TABLE user_prices ADD COLUMN photo_type TEXT CHECK (photo_type IS NULL OR photo_type IN ('image/jpeg', 'image/png', 'image/webp'));
CREATE INDEX IF NOT EXISTS idx_user_prices_photo ON user_prices(photo_key) WHERE photo_key IS NOT NULL;
