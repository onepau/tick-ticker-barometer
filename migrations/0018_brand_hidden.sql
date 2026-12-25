-- 0018: hide registry entries that are not watch brands, or merge them into one that is.
--
-- The registry was seeded from the GPHG entrant list and the Only Watch list, which also
-- name people, associations, holding companies and one-off collaborations. Rows are never
-- deleted (aliases, references, reader prices and outside links point at brands.id, and a
-- re-seed would add them back); they are hidden instead.
--
--   hidden_reason   NULL = listed. Any text = hidden from every public list, the feed, the
--                   sitemap and the reader forms; /brand/<slug> answers 410 Gone.
--   merged_into_id  Set together with hidden_reason: /brand/<slug> answers 301 to the
--                   target brand, and GPHG / Only Watch aliases resolve to the target.
--   hidden_at       When it was hidden (NULL while listed).
--
-- Additive only (ALTER TABLE ADD COLUMN); safe to run on the live database.

ALTER TABLE brands ADD COLUMN hidden_reason TEXT;
ALTER TABLE brands ADD COLUMN merged_into_id INTEGER REFERENCES brands(id);
ALTER TABLE brands ADD COLUMN hidden_at TEXT;

CREATE INDEX IF NOT EXISTS idx_brands_hidden ON brands(hidden_reason);
