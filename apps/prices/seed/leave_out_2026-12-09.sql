-- Leave out FC-718N4H6 (Manufacture Worldtimer Watch Angels): a Watch Angels edition
-- sold through that platform, not a Frédérique Constant list price (Paul, 9 Dec 2026).
-- Its snapshot from run 38 stays (append-only) but is no longer published or captured.
UPDATE watch_references
   SET active = 0,
       notes = COALESCE(notes || ' | ', '') || 'left out 9 Dec 2026: Watch Angels edition, not a list price',
       updated_at = datetime('now')
 WHERE ref_code = 'FC-718N4H6' AND active = 1
   AND brand_id = (SELECT id FROM brands WHERE slug = 'frederique-constant');
