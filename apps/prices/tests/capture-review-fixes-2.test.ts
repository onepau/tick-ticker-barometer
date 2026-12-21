// Fixes from the capture review of 21 Dec 2026 (runs 86-87): Movado's US store saved
// as CH with prices converted into francs, 56 of 322 watches read, refs made of the
// line name plus SKU, material codes (904L, TR90) and ordinals (100TH) taken as refs.
import { describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { migrationSql } from "../../../packages/shared/tests/d1-shim.ts";
import {
  handleCaptureBatch,
  marketConflict,
  marketFromUrl,
} from "../src/capture.ts";
import { LISTING_EXTRACT_SRC } from "../src/listing.ts";
import { capturePage } from "../src/bookmarklet.ts";
import { fakeR2, seededDb } from "./helpers.ts";

const NOW = new Date("2026-12-21T10:00:00Z");

describe("market from the address", () => {
  it("reads country-language addresses as the country", () => {
    expect(marketFromUrl("https://www.movado.com/us/en/shop-watches/")).toBe(
      "US",
    );
    expect(
      marketFromUrl("https://www.grand-seiko.com/ch-fr/collections/all"),
    ).toBe("CH");
    expect(marketFromUrl("https://www.acme.com/en-ch/collection/")).toBe("CH");
    expect(marketFromUrl("https://www.acme.com/fr-fr/")).toBe("FR");
    expect(marketFromUrl("https://www.acme.com/en-gb/")).toBe("UK");
    expect(marketFromUrl("https://chronoswiss.com/en/ch/products")).toBeNull();
  });

  it("names a conflict only when Paul chose a market the address contradicts", () => {
    const u = "https://www.movado.com/us/en/shop-watches/";
    expect(marketConflict(u, "CH", true)).toContain("shop for US");
    expect(marketConflict(u, "US", true)).toBe("");
    expect(marketConflict(u, "US", false)).toBe("");
    expect(marketConflict("https://www.movado.com/watches/", "CH", true)).toBe(
      "",
    );
  });
});

describe("batch from the US store saved as CH", () => {
  function db() {
    const t = seededDb();
    t.raw.exec(migrationSql("0018_brand_hidden.sql"));
    t.raw.exec(migrationSql("0019_brand_capture_hosts.sql"));
    t.raw
      .prepare(
        `INSERT INTO brands (id, slug, name, website) VALUES (900, 'movado', 'Movado', 'https://www.movado.com')`,
      )
      .run();
    return t;
  }
  const rows = [
    {
      ref: "3650257",
      price_text: "CHF1,575.00",
      name: "Heritage 1917",
      create: 1,
    },
    {
      ref: "3650249",
      price_text: "CHF825.00",
      name: "Heritage 1917",
      create: 1,
    },
  ];
  const body = (over: object = {}) => ({
    url: "https://www.movado.com/us/en/shop-watches/shop-all-watches",
    html: "<p>x</p>",
    market: "CH",
    rows,
    ...over,
  });

  it("refuses every row and says why on the dry run", async () => {
    const t = db();
    const dry = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      body({ dry_run: 1 }),
      NOW,
    );
    if (!dry.ok) throw new Error(dry.error);
    expect(dry.conversion).toContain("shop for US");
    expect(
      dry.rows.every((r) => !r.ok && /converted price/.test(r.error ?? "")),
    ).toBe(true);
    const real = await handleCaptureBatch(t.d1, fakeR2().bucket, body(), NOW);
    expect(real).toMatchObject({ ok: true, saved: 0, failed: 2 });
    expect(
      t.raw.prepare(`SELECT COUNT(*) AS n FROM price_snapshots`).get(),
    ).toEqual({ n: 0 });
  });

  it("Paul can still say the brand sets these prices itself", async () => {
    const t = db();
    const r = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      body({ not_converted: 1 }),
      NOW,
    );
    expect(r).toMatchObject({ ok: true, saved: 2, conversion: "" });
  });
});

describe("reader", () => {
  const extract = new Function(
    `${LISTING_EXTRACT_SRC}; return ttExtractListing;`,
  )() as (doc: unknown) => {
    is_listing: boolean;
    market: string;
    converted_page: string;
    page_count: number;
    items: { ref: string; price_text: string; converted?: boolean }[];
  };
  const doc = (html: string, path = "/") => {
    const d = parseHTML(`<html><body>${html}</body></html>`).document;
    (d as unknown as { location: URL }).location = new URL(
      `https://www.movado.com${path}`,
    );
    return d;
  };
  const card = (slug: string, title: string, price: string, extra = "") =>
    `<div class="tile"><a href="/us/en/shop-watches/${slug}.html">${title}</a>${extra}<span class="price">${price}</span></div>`;

  it("Movado: SKU from the link, two currencies flagged, US market, page count", () => {
    const r = extract(
      doc(
        `<h1>Shop All Watches (322 Items)</h1>` +
          card(
            "bold-evolution-2.0-3601165",
            "BOLD Evolution 2.0",
            "$750.00",
            "<span>904L</span>",
          ) +
          card(
            "heritage-1917-3650257",
            "Heritage 1917",
            "CHF1,575.00",
            "<span>TR90</span>",
          ) +
          card("heritage-1917-3650249", "Heritage 1917", "CHF825.00"),
        "/us/en/shop-watches/shop-all-watches",
      ),
    );
    expect(r.is_listing).toBe(true);
    expect(r.items.map((i) => i.ref)).toEqual([
      "3601165",
      "3650257",
      "3650249",
    ]);
    expect(r.market).toBe("US");
    expect(r.page_count).toBe(322);
    expect(r.converted_page).toBe(
      "the page shows prices in USD and CHF, so a currency app is converting them",
    );
    expect(r.items.every((i) => i.converted)).toBe(true);
  });

  it("one currency throughout is not flagged, and a page that gives no count says 0", () => {
    const r = extract(
      doc(
        card("heritage-1917-3650257", "Heritage 1917", "CHF1,575.00") +
          card("heritage-1917-3650249", "Heritage 1917", "CHF 825.00"),
      ),
    );
    expect(r.converted_page).toBe("");
    expect(r.page_count).toBe(0);
    expect(r.items.some((i) => i.converted)).toBe(false);
  });

  it("material codes and ordinals are not references", () => {
    const r = extract(
      doc(
        `<div class="tile"><a href="/w/a">Classic 100TH ANNIVERSARY 904L steel</a><span>CHF 2,000</span></div>` +
          `<div class="tile"><a href="/w/b">Sport TR90 strap AB1234</a><span>CHF 1,500</span></div>`,
      ),
    );
    expect(r.items.map((i) => i.ref)).toEqual(["AB1234"]);
  });
});

describe("capture page", () => {
  it("has the few-watches warning and the odd-cents check", () => {
    expect(capturePage("https://prices.tick-ticker.com")).toContain('id="lfew"');
    expect(capturePage("https://prices.tick-ticker.com")).toContain("odd cents");
    expect(capturePage("https://prices.tick-ticker.com")).toContain("j.conversion");
  });
});
