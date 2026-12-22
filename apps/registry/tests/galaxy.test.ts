import { beforeEach, describe, expect, it } from "vitest";
import { createRegistryApp } from "../src/app.ts";
import { DECADE, buildGalaxy, type Galaxy } from "../src/galaxy/layout.ts";
import { createTestD1, type TestD1 } from "./d1.ts";
import { seedPrices } from "./price-seed.ts";

const ctx = () => ({ waitUntil: () => {}, passThroughOnException: () => {}, props: {} }) as unknown as ExecutionContext;
const get = (t: TestD1, path: string, env: Record<string, string | undefined> = { PRICES_PUBLIC: "1" }) =>
  createRegistryApp().request(path, {}, { DB: t.db, ...env }, ctx());
const PATHS = ["/prices/galaxy", "/prices/galaxy.json", "/prices/galaxy.js"];

describe("price galaxy routes", () => {
  let t: TestD1;
  beforeEach(() => {
    t = createTestD1();
    seedPrices(t);
  });

  it("page, data and script are all 404 while prices are off, and nothing is read", async () => {
    for (const env of [{}, { PRICES_PUBLIC: "0" }, { PRICES_PUBLIC: "true" }]) {
      for (const path of PATHS) {
        const before = t.prepared();
        const res = await get(t, path, env);
        expect(res.status, path).toBe(404);
        expect(await res.text()).not.toMatch(/7,210|721000|Speedmaster|Submariner/);
        expect(t.prepared()).toBe(before);
      }
    }
    expect(await (await get(t, "/sitemap.xml", {})).text()).not.toContain("galaxy");
  });

  it("shows only brands with prices_public = 1", async () => {
    const g = (await (await get(t, "/prices/galaxy.json")).json()) as Galaxy;
    expect(g.brands.map((b) => b.slug).sort()).toEqual(["omega", "rolex"]);
    expect(await (await get(t, "/prices/galaxy")).text()).not.toMatch(/Tissot|PRX/);
    t.raw.exec("UPDATE brands SET prices_public = NULL");
    expect(((await (await get(t, "/prices/galaxy.json")).json()) as Galaxy).stars).toEqual([]);
    const empty = await (await get(t, "/prices/galaxy")).text();
    expect(empty).toContain("No public prices yet");
    expect(empty).toMatch(/noindex/);
  });

  it("leaves out flagged prices", async () => {
    t.raw.exec(`INSERT INTO price_review_flags (snapshot_id, kind, created_at) SELECT id, 'change_over_15', '2027-01-02' FROM price_snapshots WHERE reference_id = 1 AND market_code = 'CH'`);
    const g = (await (await get(t, "/prices/galaxy.json")).json()) as Galaxy;
    expect(g.stars.find((s) => s.slug.startsWith("omega/"))!.prices.map((p) => p.market)).toEqual(["FR", "US"]);
  });

  it("gives each price its own market, currency and tax treatment", async () => {
    const g = (await (await get(t, "/prices/galaxy.json")).json()) as Galaxy;
    const omega = g.stars.find((s) => s.slug === "omega/310-30-42-50-01-001")!;
    expect(omega.prices).toEqual([
      { market: "CH", currency: "CHF", amount: 721000 },
      { market: "FR", currency: "EUR", amount: 745000 },
      { market: "US", currency: "USD", amount: 700000 },
    ]);
    const html = await (await get(t, "/prices/galaxy")).text();
    expect(html).toMatch(/CHF\s7,210/);
    expect(html).toContain("Switzerland, including VAT");
  });

  it("is cached for an hour and linked from /prices and the sitemap", async () => {
    for (const p of PATHS) expect((await get(t, p)).headers.get("cache-control"), p).toBe("public, max-age=3600");
    expect(await (await get(t, "/prices")).text()).toContain('href="/prices/galaxy"');
    expect(await (await get(t, "/sitemap.xml")).text()).toContain("/prices/galaxy</loc>");
  });
});

describe("galaxy layout", () => {
  const fx = { rates: { EUR: { rate: 1, date: "2026-12-01" }, CHF: { rate: 0.9, date: "2026-12-01" }, USD: { rate: 1.2, date: "2026-12-02" } } };
  const row = (brand: string, n: number) => ({ brand_slug: brand, brand_name: brand.toUpperCase(), reference_slug: `${brand}/${n}`, ref_code: `R${n}`, ref_name: null, family: null, markets: "CH" });
  const price = (slug: string, amount_minor: number, market_code: "CH" | "US" = "CH", currency = "CHF") => ({ reference_slug: slug, market_code, currency, amount_minor });

  it("puts a tenfold price rise one decade further away, cheapest first", () => {
    const g = buildGalaxy([row("a", 1), row("b", 2), row("a", 3)], [price("a/1", 1000000), price("b/2", 100000), price("a/3", 100000000)], fx);
    expect(g.stars.map((s) => s.slug)).toEqual(["b/2", "a/1", "a/3"]);
    expect(g.stars.map((s) => s.p[2])).toEqual([0, DECADE, 3 * DECADE]);
  });
  it("places a foreign price by its value in francs but keeps the original", () => {
    const g = buildGalaxy([row("a", 1)], [price("a/1", 120000, "US", "USD")], fx);
    expect(g.stars[0]).toMatchObject({ chf: 90000, prices: [{ market: "US", currency: "USD", amount: 120000 }] });
    expect(g.fxDate).toBe("2026-12-02");
  });
  it("uses the family when a captured name is really page text", () => {
    const long = { ...row("a", 1), ref_name: "Diver ".repeat(20), family: "Diver" };
    expect(buildGalaxy([long], [price("a/1", 100)], fx).stars[0]!.name).toBe("Diver");
  });
  it("leaves out a price it cannot convert, and joins stars only within a brand", () => {
    const rows = Array.from({ length: 40 }, (_, i) => row(i % 2 ? "a" : "b", i));
    const g = buildGalaxy([...rows, row("c", 99)], [...rows.map((r, i) => price(r.reference_slug, 50000 + i * 7000)), price("c/99", 5, "US", "XXX")], fx);
    expect(g.stars).toHaveLength(40);
    expect(g.lines).toHaveLength(38); // one tree per brand
    for (const [a, b] of g.lines) expect(g.stars[a]!.b).toBe(g.stars[b]!.b);
    expect(buildGalaxy([], [], fx).stars).toEqual([]);
  });
});
