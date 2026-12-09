-- Remove the Google Analytics _gl parameter that frederiqueconstant.com appended to
-- the listing addresses captured on 9 Dec 2026 (runs 38 and 39), from the notes of
-- the references those captures created. It carries the visitor's GA client id and
-- says nothing about the watch. In every affected row it is the last parameter, so
-- everything from '&_gl=' on is dropped. Idempotent.
--
-- price_snapshots.source_url keeps the address as captured: the table is append-only
-- by design (trg_price_snapshots_no_update), and the snapshots are not changed.
UPDATE watch_references
   SET notes = substr(notes, 1, instr(notes, '&_gl=') - 1)
 WHERE instr(notes, '&_gl=') > 0
   AND instr(substr(notes, instr(notes, '&_gl=') + 1), '&') = 0;
