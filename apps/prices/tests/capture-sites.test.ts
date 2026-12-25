import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { migrationSql } from "../../../packages/shared/tests/d1-shim.ts";
import { createApp } from "../src/app.ts";
import { LISTING_EXTRACT_SRC } from "../src/listing.ts";
import {
  handleCapture,
  handleCaptureBatch,
  normaliseHost,
  resolveCaptureBrand,
} from "../src/capture.ts";
import { fakeR2, seededDb } from "./helpers.ts";

const NOW = new Date("2026-12-09T10:00:00Z");
const TOKEN = "capture-token-for-tests-0123456789";

/** seededDb plus migrations 0018 (hidden brands) and 0019 (confirmed hosts). */
function db(opts: { with0019?: boolean } = {}) {
  const t = seededDb();
  t.raw.exec(migrationSql("0018_brand_hidden.sql"));
  if (opts.with0019 !== false)
    t.raw.exec(migrationSql("0019_brand_capture_hosts.sql"));
  return t;
}
type T = ReturnType<typeof db>;
let nextId = 500;
function brand(
  t: T,
  slug: string,
  website: string | null,
  extra: { hidden?: string; mergedInto?: number } = {},
): number {
  const id = nextId++;
  t.raw
    .prepare(
      `INSERT INTO brands (id, slug, name, website, hidden_reason, merged_into_id) VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      slug,
      slug.toUpperCase(),
      website,
      extra.hidden ?? null,
      extra.mergedInto ?? null,
    );
  return id;
}
const page = (host: string, over: object = {}) => ({
  url: `https://${host}/en-ch/watches/x1`,
  html: "<html>page</html>",
  ref: "X-1",
  price_text: "CHF 1,000.00",
  create: 1,
  brand: "acme",
  name: "X One",
  ...over,
});
const count = (t: T, table: string) =>
  (t.raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number })
    .n;
const snaps = (t: T) => count(t, "price_snapshots");

describe("normaliseHost", () => {
  it("lowercases and strips one www.", () => {
    expect(normaliseHost("WWW.Acme.com")).toBe("acme.com");
    expect(normaliseHost("www.www.acme.com")).toBe("www.acme.com");
  });
});

describe("resolveCaptureBrand", () => {
  it("MANUAL_HOSTS works with and without www", async () => {
    const t = db();
    for (const h of [
      "www.rolex.com",
      "rolex.com",
      "WWW.ROLEX.COM",
      "frederiqueconstant.com",
      "www.frederiqueconstant.com",
    ]) {
      expect(await resolveCaptureBrand(t.d1, h)).toMatchObject({
        ok: true,
        via: "manual_hosts",
      });
    }
    expect(await resolveCaptureBrand(t.d1, "rolex.com")).toMatchObject({
      slug: "rolex",
    });
  });

  it("matches brands.website however it is written", async () => {
    const t = db();
    brand(t, "acme", "http://www.acme.com/");
    brand(t, "beta", "https://beta-watches.ch");
    brand(t, "gamma", "gamma.com/en/");
    for (const h of ["acme.com", "www.acme.com", "ACME.com"]) {
      expect(await resolveCaptureBrand(t.d1, h)).toEqual({
        ok: true,
        slug: "acme",
        via: "brand_website",
      });
    }
    expect(await resolveCaptureBrand(t.d1, "beta-watches.ch")).toMatchObject({
      slug: "beta",
    });
    expect(await resolveCaptureBrand(t.d1, "gamma.com")).toMatchObject({
      slug: "gamma",
    });
  });

  it("matches the exact host only, no suffix matching", async () => {
    const t = db();
    brand(t, "acme", "https://acme.com");
    expect(await resolveCaptureBrand(t.d1, "shop.acme.com")).toEqual({
      ok: false,
      reason: "unknown",
    });
    expect(await resolveCaptureBrand(t.d1, "notacme.com")).toEqual({
      ok: false,
      reason: "unknown",
    });
    expect(await resolveCaptureBrand(t.d1, "acme.com.evil.test")).toEqual({
      ok: false,
      reason: "unknown",
    });
  });

  it("ignores the website of a hidden brand", async () => {
    const t = db();
    brand(t, "ghost", "https://ghost.com", { hidden: "not a watch brand" });
    expect(await resolveCaptureBrand(t.d1, "ghost.com")).toEqual({
      ok: false,
      reason: "unknown",
    });
  });

  it("resolves a merged brand to its target", async () => {
    const t = db();
    const target = brand(t, "target", null);
    brand(t, "dupe", "https://dupe.com", {
      hidden: "duplicate of target",
      mergedInto: target,
    });
    expect(await resolveCaptureBrand(t.d1, "dupe.com")).toEqual({
      ok: true,
      slug: "target",
      via: "brand_website",
    });
    // a merged brand whose target is itself hidden does not resolve
    const hiddenTarget = brand(t, "gone", null, { hidden: "x" });
    brand(t, "dupe2", "https://dupe2.com", {
      hidden: "dup",
      mergedInto: hiddenTarget,
    });
    expect(await resolveCaptureBrand(t.d1, "dupe2.com")).toEqual({
      ok: false,
      reason: "unknown",
    });
  });

  it("two brands on one website need confirmation; a merged duplicate and its target do not clash", async () => {
    const t = db();
    brand(t, "one", "https://shared.com");
    brand(t, "two", "https://www.shared.com/x");
    expect(await resolveCaptureBrand(t.d1, "shared.com")).toEqual({
      ok: false,
      reason: "ambiguous",
    });
    const tg = brand(t, "main", "https://same.com");
    brand(t, "main-old", "https://same.com", { hidden: "dup", mergedInto: tg });
    expect(await resolveCaptureBrand(t.d1, "same.com")).toMatchObject({
      ok: true,
      slug: "main",
    });
  });

  it("refuses a retailer host even when it is listed or confirmed", async () => {
    const t = db();
    expect(await resolveCaptureBrand(t.d1, "www.bucherer.com")).toEqual({
      ok: false,
      reason: "retailer",
    });
    expect(await resolveCaptureBrand(t.d1, "bucherer.com")).toEqual({
      ok: false,
      reason: "retailer",
    });
    const id = brand(t, "buch", "https://www.bucherer.com");
    t.raw
      .prepare(
        `INSERT INTO brand_capture_hosts (host, brand_id, confirmed_at) VALUES ('bucherer.com', ?, 'x')`,
      )
      .run(id);
    expect(await resolveCaptureBrand(t.d1, "bucherer.com")).toEqual({
      ok: false,
      reason: "retailer",
    });
  });

  it("degrades when migration 0019 (and 0018) are missing", async () => {
    const t = db({ with0019: false });
    expect(await resolveCaptureBrand(t.d1, "nowhere.com")).toEqual({
      ok: false,
      reason: "unknown",
    });
    const old = seededDb(); // neither 0018 nor 0019
    expect(await resolveCaptureBrand(old.d1, "nowhere.com")).toEqual({
      ok: false,
      reason: "unknown",
    });
    expect(await resolveCaptureBrand(old.d1, "www.rolex.com")).toMatchObject({
      ok: true,
      slug: "rolex",
    });
  });
});

describe("handleCapture on unknown and confirmed sites", () => {
  it("captures directly on a website match", async () => {
    const t = db();
    brand(t, "acme", "http://www.acme.com/");
    const r = await handleCapture(t.d1, fakeR2().bucket, page("acme.com"), NOW);
    expect(r).toMatchObject({
      ok: true,
      reference: "acme/x-1",
      amount_minor: 100000,
    });
    expect(
      t.raw.prepare(`SELECT DISTINCT source FROM price_snapshots`).all(),
    ).toEqual([{ source: "brand:acme.com" }]);
  });

  it("unknown host: 409 with the page's brand hint and nothing stored", async () => {
    const t = db();
    brand(t, "acme", null);
    const sources = count(t, "price_sources");
    const r2 = fakeR2();
    const r = await handleCapture(
      t.d1,
      r2.bucket,
      page("new-brand.com", { brand_name: "  Acme Watches " }),
      NOW,
    );
    expect(r).toMatchObject({
      ok: false,
      status: 409,
      error: "unknown_site",
      host: "new-brand.com",
      brand_hint: "Acme Watches",
    });
    expect(snaps(t)).toBe(0);
    expect(count(t, "brand_capture_hosts")).toBe(0);
    expect(count(t, "price_sources")).toBe(sources);
    expect(r2.objects.size).toBe(0);
  });

  it("confirm_site stores the host and saves; the next capture needs no confirmation", async () => {
    const t = db();
    brand(t, "acme", null);
    const confirm_site = { brand: "acme", official: true, unlike_name: true };
    const r = await handleCapture(
      t.d1,
      fakeR2().bucket,
      page("www.new-brand.com", { confirm_site }),
      NOW,
    );
    expect(r).toMatchObject({ ok: true, reference: "acme/x-1" });
    expect(t.raw.prepare(`SELECT host FROM brand_capture_hosts`).all()).toEqual(
      [{ host: "new-brand.com" }],
    );
    const again = await handleCapture(
      t.d1,
      fakeR2().bucket,
      page("new-brand.com", { create: 0 }),
      NOW,
    );
    expect(again).toMatchObject({ ok: true });
    expect(snaps(t)).toBe(2);
  });

  it("confirm_site must say official: true and name a listed brand", async () => {
    const t = db();
    brand(t, "acme", null);
    brand(t, "ghost", null, { hidden: "no" });
    brand(t, "dupe", null, {
      hidden: "dup",
      mergedInto: brand(t, "tgt", null),
    });
    for (const confirm_site of [
      { brand: "acme" },
      { brand: "acme", official: false },
      { official: true, unlike_name: true },
    ]) {
      expect(
        await handleCapture(
          t.d1,
          fakeR2().bucket,
          page("n.com", { confirm_site }),
          NOW,
        ),
      ).toMatchObject({ ok: false, status: 400 });
    }
    for (const b of ["ghost", "dupe", "nope"]) {
      expect(
        await handleCapture(
          t.d1,
          fakeR2().bucket,
          page("n.com", { confirm_site: { brand: b, official: true, unlike_name: true } }),
          NOW,
        ),
      ).toMatchObject({ ok: false, status: 422 });
    }
    expect(count(t, "brand_capture_hosts")).toBe(0);
    expect(snaps(t)).toBe(0);
  });

  it("confirm_site for a retailer host is refused and stores nothing", async () => {
    const t = db();
    brand(t, "acme", null);
    const r = await handleCapture(
      t.d1,
      fakeR2().bucket,
      page("www.bucherer.com", {
        confirm_site: { brand: "acme", official: true, unlike_name: true },
      }),
      NOW,
    );
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect(r.ok ? "" : r.error).toContain("retailer");
    expect(count(t, "brand_capture_hosts")).toBe(0);
    expect(snaps(t)).toBe(0);
  });

  it("two brands on one website: 409, confirmation settles it", async () => {
    const t = db();
    brand(t, "acme", "https://shared.com");
    brand(t, "other", "https://shared.com");
    expect(
      await handleCapture(t.d1, fakeR2().bucket, page("shared.com"), NOW),
    ).toMatchObject({ ok: false, status: 409 });
    const r = await handleCapture(
      t.d1,
      fakeR2().bucket,
      page("shared.com", { confirm_site: { brand: "acme", official: true, unlike_name: true } }),
      NOW,
    );
    expect(r).toMatchObject({ ok: true });
  });

  it("without migration 0019, confirmation fails with a clear 503 and nothing is saved", async () => {
    const t = db({ with0019: false });
    brand(t, "acme", null);
    expect(
      await handleCapture(t.d1, fakeR2().bucket, page("n.com"), NOW),
    ).toMatchObject({ ok: false, status: 409 });
    const r = await handleCapture(
      t.d1,
      fakeR2().bucket,
      page("n.com", { confirm_site: { brand: "acme", official: true, unlike_name: true } }),
      NOW,
    );
    expect(r).toMatchObject({ ok: false, status: 503 });
    expect(snaps(t)).toBe(0);
  });

  it("still strips tracking parameters and respects inactive references", async () => {
    const t = db();
    brand(t, "acme", "https://acme.com");
    const r = await handleCapture(
      t.d1,
      fakeR2().bucket,
      page("acme.com", {
        url: "https://acme.com/en-ch/w/x1?utm_source=a&_gl=1",
      }),
      NOW,
    );
    expect(r).toMatchObject({ ok: true });
    t.raw
      .prepare(`UPDATE watch_references SET active = 0 WHERE slug = 'acme/x-1'`)
      .run();
    expect(
      await handleCapture(
        t.d1,
        fakeR2().bucket,
        page("acme.com", { create: 0 }),
        NOW,
      ),
    ).toMatchObject({ ok: false, status: 409 });
    expect(
      (
        t.raw.prepare(`SELECT source_url FROM price_snapshots`).get() as {
          source_url: string;
        }
      ).source_url,
    ).toBe("https://acme.com/en-ch/w/x1");
  });
});

describe("handleCaptureBatch uses the same resolver", () => {
  const rows = [{ ref: "A-1", price_text: "CHF 100.00", name: "A", create: 1 }];
  const batch = (host: string, over: object = {}) => ({
    url: `https://${host}/en-ch/collection/`,
    html: "<p>x</p>",
    market: "CH",
    rows,
    ...over,
  });

  it("direct on a website match; unknown is 409 with hint and nothing stored", async () => {
    const t = db();
    brand(t, "acme", "https://www.acme.com");
    expect(
      await handleCaptureBatch(t.d1, fakeR2().bucket, batch("acme.com"), NOW),
    ).toMatchObject({ ok: true, saved: 1 });
    const r = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch("unknown.com", { brand_name: "Acme" }),
      NOW,
    );
    expect(r).toMatchObject({
      ok: false,
      status: 409,
      error: "unknown_site",
      host: "unknown.com",
      brand_hint: "Acme",
    });
    expect(snaps(t)).toBe(1);
  });

  it("dry run with confirm_site checks but writes no host; the real save remembers it", async () => {
    const t = db();
    brand(t, "acme", null);
    const confirm_site = { brand: "acme", official: true, unlike_name: true };
    const dry = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch("n.com", { confirm_site, dry_run: 1 }),
      NOW,
    );
    expect(dry).toMatchObject({ ok: true, dry_run: true });
    expect(count(t, "brand_capture_hosts")).toBe(0);
    expect(
      await handleCaptureBatch(
        t.d1,
        fakeR2().bucket,
        batch("n.com", { confirm_site }),
        NOW,
      ),
    ).toMatchObject({ ok: true, saved: 1 });
    expect(count(t, "brand_capture_hosts")).toBe(1);
    expect(
      await handleCaptureBatch(t.d1, fakeR2().bucket, batch("www.n.com"), NOW),
    ).toMatchObject({ ok: true });
  });

  it("refuses a retailer host", async () => {
    const t = db();
    brand(t, "acme", null);
    expect(
      await handleCaptureBatch(
        t.d1,
        fakeR2().bucket,
        batch("www.bucherer.com", {
          confirm_site: { brand: "acme", official: true, unlike_name: true },
        }),
        NOW,
      ),
    ).toMatchObject({ ok: false, status: 400 });
  });
});

describe("GET /api/brands", () => {
  const get = (t: T, q: string, token?: string) =>
    createApp().request(
      `/api/brands?q=${encodeURIComponent(q)}`,
      { headers: token ? { authorization: `Bearer ${token}` } : {} },
      {
        DB: t.d1,
        EVIDENCE: fakeR2().bucket,
        CAPTURE_TOKEN: TOKEN,
      } as never,
    );

  it("needs the capture token", async () => {
    const t = db();
    expect((await get(t, "acme")).status).toBe(401);
    expect((await get(t, "acme", "wrong-wrong-wrong-wrong")).status).toBe(401);
  });

  it("returns up to 10 listed brands matching name or slug, prefix matches first", async () => {
    const t = db();
    brand(t, "x-acme", "https://x.com");
    brand(t, "acme-co", null);
    brand(t, "acme-hidden", null, { hidden: "no" });
    brand(t, "acme-merged", null, {
      hidden: "dup",
      mergedInto: brand(t, "tgt", null),
    });
    for (let i = 0; i < 12; i++) brand(t, `zeta-${i}`, null);
    const j = (await (await get(t, "acme", TOKEN)).json()) as {
      brands: { slug: string; name: string; website: string | null }[];
    };
    expect(j.brands.map((b) => b.slug)).toEqual(["acme-co", "x-acme"]);
    expect(j.brands[1]).toEqual({
      slug: "x-acme",
      name: "X-ACME",
      website: "https://x.com",
    });
    expect(
      ((await (await get(t, "zeta", TOKEN)).json()) as { brands: unknown[] })
        .brands,
    ).toHaveLength(10);
    expect(
      ((await (await get(t, "%", TOKEN)).json()) as { brands: unknown[] })
        .brands,
    ).toHaveLength(0);
    expect(
      ((await (await get(t, "", TOKEN)).json()) as { brands: unknown[] })
        .brands,
    ).toHaveLength(0);
  });
});

describe("bookmarklet brand hint", () => {
  const brandName = new Function(
    `${LISTING_EXTRACT_SRC}; return ttBrandName;`,
  )() as (d: unknown) => string;
  const ld = (o: unknown) =>
    parseHTML(
      `<html><body><script type="application/ld+json">${JSON.stringify(o)}</script></body></html>`,
    ).document;

  it("reads brand.name, a string brand, or manufacturer.name from a Product", () => {
    expect(
      brandName(
        ld({ "@type": "Product", brand: { "@type": "Brand", name: "Acme" } }),
      ),
    ).toBe("Acme");
    expect(
      brandName(ld({ "@graph": [{ "@type": "Product", brand: "Beta" }] })),
    ).toBe("Beta");
    expect(
      brandName(ld({ "@type": "Product", manufacturer: { name: "Gamma" } })),
    ).toBe("Gamma");
    expect(brandName(ld({ "@type": "Organization", name: "Nope" }))).toBe("");
  });
});

describe("brand defaults to the resolved site", () => {
  it("creates a new reference on a confirmed host with no brand typed", async () => {
    const t = db();
    brand(t, "acme", null);
    const confirm_site = { brand: "acme", official: true, unlike_name: true };
    const r = await handleCapture(t.d1, fakeR2().bucket, page("n.com", { confirm_site, brand: undefined }), NOW);
    expect(r).toMatchObject({ ok: true, reference: "acme/x-1", created: true });
    const again = await handleCapture(t.d1, fakeR2().bucket, page("n.com", { ref: "X-2", brand: undefined }), NOW);
    expect(again).toMatchObject({ ok: true, created: true });
  });

  it("still refuses a brand that contradicts the site, and a missing name", async () => {
    const t = db();
    brand(t, "acme", "https://acme.com");
    expect(await handleCapture(t.d1, fakeR2().bucket, page("acme.com", { brand: "rolex" }), NOW)).toMatchObject({ ok: false, status: 400 });
    expect(await handleCapture(t.d1, fakeR2().bucket, page("acme.com", { brand: undefined, name: "" }), NOW)).toMatchObject({ ok: false, status: 400, error: "create=1 needs name" });
    expect(await handleCapture(t.d1, fakeR2().bucket, page("acme.com", { create: 0, brand: undefined }), NOW)).toMatchObject({ ok: false, status: 404, brand: "acme" });
  });
});

describe("wrangler routes", () => {
  it("every /api route in app.ts has a route pattern in wrangler.toml", () => {
    const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
    const patterns = [...toml.matchAll(/pattern = "prices\.tick-ticker\.com([^"]*)"/g)].map((m) => m[1]!);
    const covered = (path: string) => patterns.some((p) => (p.endsWith("*") ? path.startsWith(p.slice(0, -1)) : path === p));
    const src = readFileSync(new URL("../src/app.ts", import.meta.url), "utf8");
    const paths = [...src.matchAll(/app\.(?:get|post|put|delete)\("(\/[^"]*)"/g)].map((m) => m[1]!);
    expect(paths).toContain("/api/brands");
    for (const path of paths) expect(covered(path), path).toBe(true);
  });
});

describe("general card reader: a collection page with no product data (Grand Seiko)", () => {
  const extract = new Function(
    `${LISTING_EXTRACT_SRC}; return ttExtractListing;`,
  )() as (doc: unknown) => {
    is_listing: boolean;
    items: { ref: string; price_text: string; name: string; product_url: string; on_sale?: boolean }[];
    market: string;
    currency: string;
  };
  const gs = () =>
    parseHTML(
      readFileSync(new URL("./fixtures/grand-seiko-listing-ch.html", import.meta.url), "utf8"),
    ).document;

  it("reads reference, price, name and link from the on-screen cards; market from /ch-fr/", () => {
    const r = extract(gs());
    expect(r.is_listing).toBe(true);
    expect(r.items.map((i) => [i.ref, i.price_text, i.product_url])).toEqual([
      ["SBGX363", "CHF 3,700.00", "https://www.grand-seiko.com/ch-fr/collections/sbgx363g"],
      ["SBGX365", "CHF 3,700.00", "https://www.grand-seiko.com/ch-fr/collections/sbgx365g"],
      ["SBGW325", "CHF 5,700.00", "https://www.grand-seiko.com/ch-fr/collections/sbgw325g"],
    ]);
    expect(r.items[0]!.name).toBe("Heritage Collection Jan.2027ReleaseDate");
    expect(r.market).toBe("CH");
    expect(r.currency).toBe("CHF");
  });

  const cards = (cardsHtml: string, head = "") =>
    parseHTML(`<html><head>${head}</head><body><main>${cardsHtml}</main></body></html>`).document;

  it("takes the reference from the link's tail when the card text has none (Glashütte-style URLs)", () => {
    const c = (n: number, p: string) =>
      `<div class="card"><a href="https://brand.example/fr-ch/montres/senator-chronograph-1-37-24-01-02-6${n}"><h3>Senator Chronographe</h3><span>${p}</span></a></div>`;
    const r = extract(cards(c(1, "CHF 12’300.–") + c(2, "CHF 9’800.–")));
    expect(r.items.map((i) => [i.ref, i.price_text, i.name])).toEqual([
      ["1-37-24-01-02-61", "CHF 12’300.–", "Senator Chronographe"],
      ["1-37-24-01-02-62", "CHF 9’800.–", "Senator Chronographe"],
    ]);
    expect(r.market).toBe("");
  });

  it("prefers a data-…ref attribute, and marks a struck-through price as a sale", () => {
    const r = extract(
      cards(
        `<li data-product-ref="AB1234"><a href="/w/1">Model One Calibre 9SA5</a><del>€ 5.200</del></li>` +
          `<li data-product-ref="AB1235"><a href="/w/2">Model Two</a><span>€ 6.100</span></li>`,
      ),
    );
    expect(r.items.map((i) => [i.ref, i.price_text, !!i.on_sale])).toEqual([
      ["AB1234", "€ 5.200", true],
      ["AB1235", "€ 6.100", false],
    ]);
  });

  it("needs two priced cards with links, and stays off product pages", () => {
    const two = `<div><a href="/a/xy1234">XY1234</a><p>CHF 1,000</p></div><div><a href="/a/xy1235">XY1235</a><p>CHF 2,000</p></div>`;
    expect(extract(cards(`<div><a href="/a/xy1234">XY1234</a><p>CHF 1,000</p></div>`)).is_listing).toBe(false);
    expect(extract(cards(`<div><span>XY1234</span><p>CHF 1,000</p></div><div><span>XY1235</span><p>CHF 2,000</p></div>`)).is_listing).toBe(false);
    expect(extract(cards(two)).is_listing).toBe(true);
    expect(extract(cards(two, `<meta property="og:type" content="product">`)).is_listing).toBe(false);
    const oneProduct = `<script type="application/ld+json">${JSON.stringify({
      "@type": "Product", sku: "XY9999", offers: { price: "5000", priceCurrency: "CHF" },
    })}</script>`;
    expect(extract(cards(two, oneProduct)).is_listing).toBe(false);
  });

  it("reads the market whichever way round the address puts country and language", () => {
    const at = (path: string) =>
      extract(cards("", `<link rel="canonical" href="https://b.example${path}">`)).market;
    expect([at("/ch-fr/x"), at("/fr-ch/x"), at("/en-gb/x"), at("/us-en/x"), at("/fr-fr/x"), at("/de-de/x")]).toEqual(
      ["CH", "CH", "UK", "US", "FR", ""],
    );
  });

  it("the rows it reads save through the batch endpoint once the site is confirmed", async () => {
    const t = db();
    brand(t, "gs-test", null);
    const r = extract(gs());
    const res = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      {
        url: "https://www.grand-seiko.com/ch-fr/collections/all",
        html: "<html>gs</html>",
        market: r.market,
        rows: r.items.map((i) => ({ ...i, create: 1 })),
        confirm_site: { brand: "gs-test", official: true, unlike_name: true },
      },
      NOW,
    );
    expect(res).toMatchObject({ ok: true, saved: 3 });
    expect(
      t.raw.prepare(`SELECT amount_minor, currency, market_code FROM price_snapshots ORDER BY id`).all(),
    ).toEqual([
      { amount_minor: 370000, currency: "CHF", market_code: "CH" },
      { amount_minor: 370000, currency: "CHF", market_code: "CH" },
      { amount_minor: 570000, currency: "CHF", market_code: "CH" },
    ]);
  });
});

describe("general card reader: card text in separate pieces (IWC, Junghans)", () => {
  const extract = new Function(`${LISTING_EXTRACT_SRC}; return ttExtractListing;`)() as (doc: unknown) => {
    is_listing: boolean;
    items: { ref: string; price_text: string; name: string; product_url: string }[];
    market: string;
    currency: string;
  };
  const doc = (body: string, canon = "") =>
    parseHTML(`<html><head>${canon ? `<link rel="canonical" href="${canon}">` : ""}</head><body>${body}</body></html>`).document;

  it("reads a reference that sits right after the price with no space in the text (IWC)", () => {
    const card = (ref: string, price: string, name: string) =>
      `<div class="phxsg-product-card"><div class="c"><div class="t"><a href="https://www.iwc.com/ch-en/watches/pilot-watches/${ref.toLowerCase()}-x"><span>${name}</span></a></div>` +
      `<div class="p"><span><span data-price="currency">CHF</span> <span data-price="value">${price}</span></span></div><div class="ref">${ref}</div></div>` +
      `<button><span class="sr-only">Add To Wishlist</span></button></div>`;
    const r = extract(doc(card("IW388121", "7'700", "Pilot's Watch Chronograph 41") + card("IW389411", "10'500", "Pilot's Watch Chronograph 41 George Russell"), "https://www.iwc.com/ch-en/watches/pilot-watches"));
    expect(r.is_listing).toBe(true);
    expect(r.items.map((i) => [i.ref, i.price_text, i.name])).toEqual([
      ["IW388121", "CHF 7'700", "Pilot's Watch Chronograph 41 Add To Wishlist"],
      ["IW389411", "CHF 10'500", "Pilot's Watch Chronograph 41 George Russell Add To Wishlist"],
    ]);
    expect([r.market, r.currency]).toEqual(["CH", "CHF"]);
  });

  it("reads an article number with slash and dot, and ignores a price filter without links (Junghans)", () => {
    const card = (ref: string, price: string) =>
      `<div class="card"><a href="/en/watches/meister/meister-automatic"><img alt=""></a><div class="text-xs">Article no.: ${ref}</div>` +
      `<a href="/en/watches/meister/meister-automatic"><h3>Meister Automatic</h3></a><div>Meister</div><div><div class="text-xl">${price}</div><div>incl. VAT</div></div></div>`;
    const filter = `<fieldset><div><span>1.000&nbsp;€</span><span>2.800&nbsp;€</span></div></fieldset>`;
    const r = extract(doc(filter + `<div class="grid">${card("27/4243.46", "1.490,00&nbsp;€")}${card("27/4416.02", "1.440,00&nbsp;€")}</div>`, "https://junghans.de/en/watches/meister"));
    expect(r.items.map((i) => [i.ref, i.price_text, i.name])).toEqual([
      ["27/4243.46", "1.490,00 €", "Article no.: Meister Automatic Meister incl. VAT"],
      ["27/4416.02", "1.440,00 €", "Article no.: Meister Automatic Meister incl. VAT"],
    ]);
    expect([r.market, r.currency]).toEqual(["", "EUR"]);
  });
});

describe("general card reader: a currency-converter widget (Magana, run 65/66)", () => {
  const extract = new Function(`${LISTING_EXTRACT_SRC}; return ttExtractListing;`)() as (doc: unknown) => {
    is_listing: boolean;
    items: { ref: string; price_text: string; name: string; product_url: string; converted?: boolean }[];
  };
  /* Trimmed from the evidence of run 66: the shop's own price (Dhs.) is hidden and a
     third-party widget shows a conversion to CHF, split into symbol and digits. */
  const card = (slug: string, title: string, dhs: string, chf: string) =>
    `<li><div class="resource-card"><a class="resource-card__link" href="/products/${slug}"><span class="visually-hidden">${title}</span></a>` +
    `<div class="resource-card__content"><p class="resource-card__title">${title}</p><div><span class="price">` +
    `<bdi data-cbb-price-processed="true" style="display: none;">${dhs}</bdi>` +
    `<span class="currency-converter-wrapper-amount-box"><span class="currency-converter-amount-box"><span class="currency-converter-amount cbb-price-currency-CHF">` +
    `<span class="cbb-price-symbol">CHF</span><span class="cbb-price-digits">${chf}</span></span></span></span></span></div></div></div></li>`;
  const doc = () =>
    parseHTML(`<html><head></head><body><ul>${card("tanja-tigers-eye", "TANJA: Tiger's Eye", "Dhs. 2,749.00", "641.44")}${card("tanja-meteorite", "TANJA: Meteorite", "Dhs. 3,949.00", "921.44")}</ul></body></html>`).document;

  it("never takes the price digits as the reference: cards with no reference give no rows", () => {
    const r = extract(doc());
    expect(r.items).toEqual([]);
    expect(r.is_listing).toBe(false);
  });

  it("marks converted prices so they start unticked, and keeps prices out of the name", () => {
    const withRef = () =>
      parseHTML(`<html><head></head><body><ul>${card("tanja-tigers-eye", "TANJA: Tiger's Eye MG1001", "Dhs. 2,749.00", "641.44")}${card("tanja-meteorite", "TANJA: Meteorite MG1002", "Dhs. 3,949.00", "921.44")}</ul></body></html>`).document;
    const r = extract(withRef());
    expect(r.items.map((i) => i.ref)).toEqual(["MG1001", "MG1002"]);
    for (const it of r.items) {
      expect(it.converted).toBe(true);
      expect(it.name).not.toMatch(/Dhs|CHF|\d,\d{3}/);
    }
  });
});

describe("Shopify collection pages: the web pixels list (Norqain, Farer, Atowak, D1 Milano, 16–20 Dec)", () => {
  const extract = new Function(`${LISTING_EXTRACT_SRC}; return ttExtractListing;`)() as (doc: unknown) => {
    is_listing: boolean;
    items: { ref: string; price_text: string; name: string; product_url: string; on_sale?: boolean; converted?: boolean }[];
    market: string;
    currency: string;
  };
  type V = { sku: string; title: string; product: string; url: string; amount: number };
  const page = (vs: V[], o: { country?: string; cur?: string; rate?: string; cards?: string } = {}) => {
    const cur = o.cur ?? "CHF";
    const ev = [["page_viewed", {}], ["collection_viewed", { collection: { id: "", title: "All", productVariants: vs.map((v) => ({
      price: { amount: v.amount, currencyCode: cur }, product: { title: v.product, vendor: "X", id: "1", url: v.url, type: "Watch" }, id: "2", sku: v.sku, title: v.title,
    })) } }]];
    const attr = JSON.stringify(ev).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    return parseHTML(
      `<html><head><script>Shopify.shop = "x.myshopify.com"; Shopify.country = "${o.country ?? "CH"}"; Shopify.currency = {"active":"${cur}","rate":"${o.rate ?? "1.0"}"};</script></head>` +
      `<body><script id="web-pixels-manager-setup" data-events="${attr}"></script><main>${o.cards ?? ""}</main></body></html>`,
    ).document;
  };
  const norqain: V[] = [
    { sku: "N3000.07Q27.B07.R01", title: "Turquoise Mesh Rubber / Pin buckle", product: "Wild ONE Skeleton", url: "/products/wild-one-skeleton-42mm-turquoise", amount: 5250.0 },
    { sku: "N1300.08S01.G01.R01", title: "Default Title", product: "Adventure Steel", url: "/products/adventure-40mm-grey", amount: 3200.0 },
    { sku: "", title: "Regular / Grey Suede", product: "Alert Navy - 36mm", url: "/products/alert-navy-36mm", amount: 1335.0 },
  ];

  it("reads SKU, price, currency, name and link from Shopify's own list, and leaves out rows with no SKU", () => {
    const r = extract(page(norqain));
    expect(r.is_listing).toBe(true);
    expect(r.items.map((i) => [i.ref, i.price_text, i.name, i.product_url])).toEqual([
      ["N3000.07Q27.B07.R01", "CHF 5250", "Wild ONE Skeleton – Turquoise Mesh Rubber / Pin buckle", "/products/wild-one-skeleton-42mm-turquoise"],
      ["N1300.08S01.G01.R01", "CHF 3200", "Adventure Steel", "/products/adventure-40mm-grey"],
    ]);
    expect([r.market, r.currency]).toEqual(["CH", "CHF"]);
    expect(r.items.some((i) => i.converted || i.on_sale)).toBe(false);
  });

  it("takes the shop country as market only when the prices are in its currency", () => {
    expect(extract(page(norqain, { country: "CH", cur: "EUR" })).market).toBe("");
    expect(extract(page(norqain, { country: "FR", cur: "EUR" })).market).toBe("FR");
    expect(extract(page(norqain, { country: "GB", cur: "GBP" })).market).toBe("UK");
    expect(extract(page(norqain, { country: "BM", cur: "USD" })).market).toBe("");
  });

  it("marks prices Shopify Markets converts automatically (rate other than 1)", () => {
    const r = extract(page(norqain, { rate: "0.88768" }));
    expect(r.items.map((i) => i.converted)).toEqual([true, true]);
  });

  it("calls a row a sale only when its own card strikes through a higher price", () => {
    const card = (url: string, struck: string) => `<div class="card"><a href="${url}">x</a><dd class="price"><s>${struck}</s> <span>now</span></dd></div>`;
    const r = extract(page(norqain, {
      cards: card("/products/wild-one-skeleton-42mm-turquoise", "CHF 5,900.00") + card("/products/adventure-40mm-grey", "CHF 3,200.00"),
    }));
    expect(r.items.map((i) => !!i.on_sale)).toEqual([true, false]);
  });
});

describe("card reader and WooCommerce fixes from the 16–20 Dec page copies", () => {
  const extract = new Function(`${LISTING_EXTRACT_SRC}; return ttExtractListing;`)() as (doc: unknown) => {
    is_listing: boolean;
    unpriced_list: boolean;
    items: { ref: string; price_text: string; product_url: string }[];
  };

  it("prefers a reference the card labels (Ref. MDS300T) to a shop code in the link (Marnaut)", () => {
    const card = (ref: string, code: string, price: string) =>
      `<div class="item"><a href="https://www.marnaut.com/watches/p/marnaut-dark-surge-300-${code}"><img alt=""></a>` +
      `<div class="meta">Ref. ${ref}</div><div class="title">The Dark Surge 300</div><div class="price">${price}</div></div>`;
    const r = extract(parseHTML(`<html><body>${card("MDS300T", "zt7pd", "€1,099")}${card("MDS300B", "qk2mx", "€999")}</body></html>`).document);
    expect(r.items.map((i) => [i.ref, i.price_text])).toEqual([["MDS300T", "€1,099"], ["MDS300B", "€999"]]);
  });

  it("gives no rows for WooCommerce cards with only an internal id and no price on screen (Emile Chouriet)", () => {
    const card = (id: number, slug: string) =>
      `<div class="product-card"><a href="https://www.emilechouriet.com/product/${slug}/"><h3>${slug}</h3></a><a href="?show_popin=1"><span>Sold out</span></a></div>` +
      `<span class="gtm4wp_productdata" data-gtm4wp_product_data="${JSON.stringify({ internal_id: id, item_id: String(id), item_name: slug, sku: String(id), price: 750, id: String(id), productlink: `https://www.emilechouriet.com/product/${slug}/` }).replace(/"/g, "&quot;")}"></span>`;
    const r = extract(parseHTML(`<html><body><div class="loop">${card(820, "odyssee-blue")}${card(1614, "odyssee-green")}</div></body></html>`).document);
    expect(r.items).toEqual([]);
    expect(r.is_listing).toBe(false);
    expect(r.unpriced_list).toBe(true);
  });
});
