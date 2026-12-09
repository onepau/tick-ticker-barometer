-- Remove the Google Analytics _gl parameter that frederiqueconstant.com appended to
-- the listing addresses captured on 9 Dec 2026 (runs 38 and 39). It carries the
-- visitor's GA client id and says nothing about the price. In every affected row it
-- is the last parameter, so everything from '&_gl=' on is dropped. Idempotent:
-- rows without '&_gl=', or with another parameter after it, are left alone.
UPDATE price_snapshots
   SET source_url = substr(source_url, 1, instr(source_url, '&_gl=') - 1)
 WHERE instr(source_url, '&_gl=') > 0
   AND instr(substr(source_url, instr(source_url, '&_gl=') + 1), '&') = 0;

UPDATE watch_references
   SET notes = substr(notes, 1, instr(notes, '&_gl=') - 1)
 WHERE instr(notes, '&_gl=') > 0
   AND instr(substr(notes, instr(notes, '&_gl=') + 1), '&') = 0;
