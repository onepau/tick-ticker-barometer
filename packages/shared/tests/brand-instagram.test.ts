import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { freshPriceDb, migrationSql } from './d1-shim.ts';

const SEED = readFileSync(
  fileURLToPath(new URL('../../../apps/registry/seed/instagram_2026-12-20.sql', import.meta.url)),
  'utf8',
);
const seedSlugs = [...SEED.matchAll(/WHERE slug = '([^']+)'/g)].map((m) => m[1]);

function db() {
  const t = freshPriceDb(['0005_registry_entities.sql', '0018_brand_hidden.sql']);
  t.raw.exec(migrationSql('0020_brand_instagram.sql'));
  const ins = t.raw.prepare('INSERT INTO brands (slug, name) VALUES (?, ?)');
  for (const s of seedSlugs) ins.run(s, s);
  return t;
}
const handle = (t: ReturnType<typeof db>, slug: string) =>
  (t.raw.prepare('SELECT instagram FROM brands WHERE slug = ?').get(slug) as { instagram: string | null })
    .instagram;

describe('migration 0020 and the Instagram seed', () => {
  it('stores one valid, distinct handle per seeded brand', () => {
    const t = db();
    t.raw.exec(SEED);
    expect(seedSlugs.length).toBe(71);
    const n = t.raw.prepare('SELECT COUNT(*) AS n FROM brands WHERE instagram IS NOT NULL').get() as { n: number };
    expect(n.n).toBe(71);
    expect(handle(t, 'ciga-design')).toBe('cigadesign.global');
    expect(handle(t, 'bchh')).toBe('bc.hautehorlogerie');
  });

  it('never overwrites a handle already set', () => {
    const t = db();
    t.raw.exec("UPDATE brands SET instagram = 'selten.official' WHERE slug = 'selten'");
    t.raw.exec(SEED);
    expect(handle(t, 'selten')).toBe('selten.official');
  });

  it('rejects upper case, an @, a URL and a handle used by another brand', () => {
    const t = db();
    t.raw.exec(SEED);
    for (const bad of ['Selten', '@selten', 'instagram.com/selten', 'a'.repeat(31)])
      expect(() => t.raw.exec(`UPDATE brands SET instagram = '${bad}' WHERE slug = 'taos'`)).toThrow();
    expect(() => t.raw.exec("UPDATE brands SET instagram = 'seltenwatch' WHERE slug = 'taos'")).toThrow();
  });
});
