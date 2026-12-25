-- Brand Instagram handles, 21 Dec 2026, from the Instagram tabs open in Paul's Chrome.
-- Matched by name; by hand: z.l.toh_watches = ZLTD (founder's account), jiro.katayama =
-- Otsuka Lotec (its watchmaker), jmfleury_official = Jean-Marc Fleury (not Fleury).
-- thomas-mercer and the-unnamed-society are hidden; stored anyway. Never overwrites a
-- handle already set. Apply with
--   wrangler d1 execute baromontres --remote --yes --file apps/registry/seed/instagram_2026-12-21.sql

UPDATE brands SET instagram = 'vulcain_watches', updated_at = datetime('now') WHERE slug = 'vulcain' AND instagram IS NULL;
UPDATE brands SET instagram = 'raketawatches', updated_at = datetime('now') WHERE slug = 'raketa' AND instagram IS NULL;
UPDATE brands SET instagram = 'z.l.toh_watches', updated_at = datetime('now') WHERE slug = 'zltd' AND instagram IS NULL;
UPDATE brands SET instagram = 'zeitwinkel.ch', updated_at = datetime('now') WHERE slug = 'zeitwinkel' AND instagram IS NULL;
UPDATE brands SET instagram = 'yosuke.sekiguchi.ch', updated_at = datetime('now') WHERE slug = 'yosuke-sekiguchi' AND instagram IS NULL;
UPDATE brands SET instagram = 'vianney_halter_official', updated_at = datetime('now') WHERE slug = 'vianney-halter' AND instagram IS NULL;
UPDATE brands SET instagram = 'vanguart', updated_at = datetime('now') WHERE slug = 'vanguart' AND instagram IS NULL;
UPDATE brands SET instagram = 'urbanjurgensen', updated_at = datetime('now') WHERE slug = 'urban-jurgensen' AND instagram IS NULL;
UPDATE brands SET instagram = 'thomasmerceruk', updated_at = datetime('now') WHERE slug = 'thomas-mercer' AND instagram IS NULL;
UPDATE brands SET instagram = 'technomarine', updated_at = datetime('now') WHERE slug = 'technomarine' AND instagram IS NULL;
UPDATE brands SET instagram = 'stephanepierrewatches', updated_at = datetime('now') WHERE slug = 'stephane-pierre' AND instagram IS NULL;
UPDATE brands SET instagram = 'sinn_spezialuhren', updated_at = datetime('now') WHERE slug = 'sinn' AND instagram IS NULL;
UPDATE brands SET instagram = 'simon_brette_watches', updated_at = datetime('now') WHERE slug = 'simon-brette' AND instagram IS NULL;
UPDATE brands SET instagram = 'sherpa_watches', updated_at = datetime('now') WHERE slug = 'sherpa' AND instagram IS NULL;
UPDATE brands SET instagram = 'sarcarofficial', updated_at = datetime('now') WHERE slug = 'sarcar' AND instagram IS NULL;
UPDATE brands SET instagram = 'qianguobiao', updated_at = datetime('now') WHERE slug = 'qian-guobiao' AND instagram IS NULL;
UPDATE brands SET instagram = 'petermann_bedat', updated_at = datetime('now') WHERE slug = 'petermann-bedat' AND instagram IS NULL;
UPDATE brands SET instagram = 'paulpicotwatches', updated_at = datetime('now') WHERE slug = 'paul-picot' AND instagram IS NULL;
UPDATE brands SET instagram = 'patriawatchco', updated_at = datetime('now') WHERE slug = 'patria' AND instagram IS NULL;
UPDATE brands SET instagram = 'jiro.katayama', updated_at = datetime('now') WHERE slug = 'otsuka-lotec' AND instagram IS NULL;
UPDATE brands SET instagram = 'montawatch', updated_at = datetime('now') WHERE slug = 'monta' AND instagram IS NULL;
UPDATE brands SET instagram = 'mermont.ch', updated_at = datetime('now') WHERE slug = 'mermont' AND instagram IS NULL;
UPDATE brands SET instagram = 'mcgoniglewatches', updated_at = datetime('now') WHERE slug = 'mcgonigle' AND instagram IS NULL;
UPDATE brands SET instagram = 'mauronmusy', updated_at = datetime('now') WHERE slug = 'mauron-musy' AND instagram IS NULL;
UPDATE brands SET instagram = 'krayon.ch', updated_at = datetime('now') WHERE slug = 'krayon' AND instagram IS NULL;
UPDATE brands SET instagram = 'jmfleury_official', updated_at = datetime('now') WHERE slug = 'jean-marc-fleury' AND instagram IS NULL;
UPDATE brands SET instagram = 'hazemannmonnin', updated_at = datetime('now') WHERE slug = 'hazemann-monnin' AND instagram IS NULL;
UPDATE brands SET instagram = 'haute_rive_watches_official', updated_at = datetime('now') WHERE slug = 'haute-rive' AND instagram IS NULL;
UPDATE brands SET instagram = 'guebly.watches', updated_at = datetime('now') WHERE slug = 'guebly' AND instagram IS NULL;
UPDATE brands SET instagram = 'gelfman.ch', updated_at = datetime('now') WHERE slug = 'gelfman' AND instagram IS NULL;
UPDATE brands SET instagram = 'felipepikullik_official', updated_at = datetime('now') WHERE slug = 'felipe-pikullik' AND instagram IS NULL;
UPDATE brands SET instagram = 'dunselman_watchmaking_', updated_at = datetime('now') WHERE slug = 'dunselman-watchmaking' AND instagram IS NULL;
UPDATE brands SET instagram = 'chopinwatches', updated_at = datetime('now') WHERE slug = 'chopin' AND instagram IS NULL;
UPDATE brands SET instagram = 'buhlmann_watches', updated_at = datetime('now') WHERE slug = 'buhlmann' AND instagram IS NULL;
UPDATE brands SET instagram = 'bogneri.watches', updated_at = datetime('now') WHERE slug = 'bogneri' AND instagram IS NULL;
UPDATE brands SET instagram = 'beauregardwatches', updated_at = datetime('now') WHERE slug = 'beauregard' AND instagram IS NULL;
UPDATE brands SET instagram = 'antoinepreziusogeneva_official', updated_at = datetime('now') WHERE slug = 'antoine-preziuso' AND instagram IS NULL;
UPDATE brands SET instagram = 'theunnamedsociety', updated_at = datetime('now') WHERE slug = 'the-unnamed-society' AND instagram IS NULL;
