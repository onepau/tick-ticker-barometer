// Fixes from the capture review of 20 Dec 2026: converted prices (Shopify Markets,
// WOOCS), strap variants (Hanhart), repeated pages (Yema), retailers confirmed as a
// brand's site (Squale via longislandwatch.com), and reader misses (Farer SKUs,
// NOMOS "Ref. 122 / 123", sizes in links, "895.00 USD", WooCommerce internal ids).
import { describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { migrationSql } from "../../../packages/shared/tests/d1-shim.ts";
import {
  handleCaptureBatch,
  hostLooksLikeBrand,
  pageConversion,
} from "../src/capture.ts";
import type { BatchRow } from "../src/capture.ts";
import { LISTING_EXTRACT_SRC } from "../src/listing.ts";
import { fakeR2, seededDb } from "./helpers.ts";

const NOW = new Date("2026-12-20T10:00:00Z");

function db() {
  const t = seededDb();
  t.raw.exec(migrationSql("0018_brand_hidden.sql"));
  t.raw.exec(migrationSql("0019_brand_capture_hosts.sql"));
  t.raw
    .prepare(
      `INSERT INTO brands (id, slug, name, website) VALUES (900, 'acme', 'Acme', 'https://www.acme.com')`,
    )
    .run();
  return t;
}
function ref(t: ReturnType<typeof db>, code: string) {
  t.raw
    .prepare(
      `INSERT INTO watch_references (brand_id, slug, ref_code, name) VALUES (900, ?, ?, ?)`,
    )
    .run(`acme/${code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, code, code);
}
const SHOPIFY_CHF = `<script>Shopify.currency = {"active":"CHF","rate":"0.89172"};</script>`;
const WOOCS = `<script>var woocs_current_currency = {"name":"CHF","rate":0.99}; var woocs_default_currency = {"name":"EUR","rate":1};</script>`;

const batch = (rows: BatchRow[], over: object = {}) => ({
  url: "https://www.acme.com/en-ch/collection/",
  html: "<p>x</p>",
  market: "CH",
  rows,
  ...over,
});
const row = (r: string, price = "CHF 1,500.00", extra: object = {}): BatchRow => ({
  ref: r,
  price_text: price,
  name: `Watch ${r}`,
  create: 1,
  ...extra,
});

describe("pageConversion", () => {
  it("finds Shopify Markets and WOOCS conversions, and nothing on a plain page", () => {
    expect(pageConversion(SHOPIFY_CHF)).toContain("Shopify converts");
    expect(
      pageConversion(
        `<script>Shopify.currency = {"active":"CHF","rate":"1.0"};</script>`,
      ),
    ).toBe("");
    expect(pageConversion(WOOCS)).toContain("EUR prices into CHF");
    expect(pageConversion("<p>CHF 1,000</p>")).toBe("");
  });
});

describe("converted prices are refused", () => {
  it("refuses every row when the page copy shows a conversion; the override saves", async () => {
    const t = db();
    const r1 = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch([row("AC-100"), row("AC-200")], { html: SHOPIFY_CHF }),
      NOW,
    );
    expect(r1).toMatchObject({ ok: true, saved: 0, failed: 2 });
    if (r1.ok) expect(r1.rows[0]!.error).toContain("converted price");
    const r2 = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch([row("AC-100"), row("AC-200")], { html: WOOCS, not_converted: 1 }),
      NOW,
    );
    expect(r2).toMatchObject({ ok: true, saved: 2, failed: 0 });
  });

  it("refuses a row the reader marked converted", async () => {
    const t = db();
    const r = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch([row("AC-100", undefined, { converted: true }), row("AC-200")]),
      NOW,
    );
    expect(r).toMatchObject({ ok: true, saved: 1, failed: 1 });
    if (r.ok) expect(r.rows[0]!.error).toContain("currency app");
  });
});

describe("strap variants and duplicates (Hanhart)", () => {
  it("a different four-digit ending is a different watch; the same reference twice keeps the first", async () => {
    const t = db();
    ref(t, "712.200-6428");
    ref(t, "712.200-");
    const r = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch(
        [
          row("712.200-6428", "CHF 1,882.00"),
          row("712.200-9228", "CHF 2,050.00"),
          row("712.200-", "CHF 1,900.00"),
        ],
        { dry_run: 1 },
      ),
      NOW,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rows[0]).toMatchObject({ ok: true });
    expect(r.rows[0]!.new).toBeFalsy();
    // 712.200-9228 is not 712.200-6428: it matches the suffix-less 712.200- (no ending of its own)
    expect(r.rows[1]).toMatchObject({ ok: true });
    // 712.200- is now the same reference as the row before: refused as a repeat
    expect(r.rows[2]!.ok).toBe(false);
    expect(r.rows[2]!.error).toContain("listed twice");
  });

  it("without a suffix-less reference, a new ending is a new reference", async () => {
    const t = db();
    ref(t, "712.200-6428");
    const r = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch([row("712.200-9228")], { dry_run: 1 }),
      NOW,
    );
    expect(r.ok && r.rows[0]).toMatchObject({ ok: true, new: true });
  });
});

describe("repeated page (Yema ?page=2)", () => {
  it("a dry run of the same watches at the same prices names the earlier run", async () => {
    const t = db();
    const rows = ["AC-1", "AC-2", "AC-3", "AC-4", "AC-5", "AC-6"].map((r) =>
      row(r),
    );
    const first = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch(rows),
      NOW,
    );
    expect(first).toMatchObject({ ok: true, saved: 6 });
    const again = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch(rows, {
        url: "https://www.acme.com/en-ch/collection/?page=2",
        dry_run: 1,
      }),
      NOW,
    );
    expect(again.ok && first.ok && again.repeat_of_run).toBe(
      first.ok ? first.run_id : -1,
    );
    const other = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch(
        rows.map((r) => ({ ...r, price_text: "CHF 2,500.00" })),
        { dry_run: 1 },
      ),
      NOW,
    );
    expect(other.ok && other.repeat_of_run).toBeNull();
  });
});

describe("a site unlike the brand's name needs a second confirmation", () => {
  it("hostLooksLikeBrand", () => {
    expect(hostLooksLikeBrand("longislandwatch.com", "squale", "Squale")).toBe(
      false,
    );
    expect(hostLooksLikeBrand("www.squale.ch", "squale", "Squale")).toBe(true);
    expect(
      hostLooksLikeBrand(
        "nomos-glashuette.com",
        "nomos-glashutte",
        "NOMOS Glashütte",
      ),
    ).toBe(true);
    expect(hostLooksLikeBrand("ch.mondaine.com", "mondaine", "Mondaine")).toBe(
      true,
    );
  });

  it("409 confirm_unlike_name, then saves with unlike_name", async () => {
    const t = db();
    t.raw
      .prepare(
        `INSERT INTO brands (id, slug, name) VALUES (901, 'squale', 'Squale')`,
      )
      .run();
    const url = "https://longislandwatch.com/collections/squale";
    const r1 = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch([row("1521-026")], {
        url,
        market: "US",
        confirm_site: { brand: "squale", official: true },
      }),
      NOW,
    );
    expect(r1).toMatchObject({
      ok: false,
      status: 409,
      error: "confirm_unlike_name",
      brand_hint: "Squale",
    });
    const r2 = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      batch([row("1521-026", "$1,000.00")], {
        url,
        market: "US",
        confirm_site: { brand: "squale", official: true, unlike_name: true },
      }),
      NOW,
    );
    expect(r2).toMatchObject({ ok: true, saved: 1 });
  });
});

describe("reader fixes", () => {
  const extract = new Function(
    `${LISTING_EXTRACT_SRC}; return ttExtractListing;`,
  )() as (doc: unknown) => {
    is_listing: boolean;
    unreferenced_list?: boolean;
    unpriced_list?: boolean;
    shop_variants?: number;
    converted_page?: string;
    items: { ref: string; price_text: string; converted?: boolean }[];
  };
  const doc = (html: string) =>
    parseHTML(`<html><body>${html}</body></html>`).document;

  it("Shopify: SKUs without digits and with '+' are read; variant count is reported", () => {
    const ev = JSON.stringify([
      [
        "collection_viewed",
        {
          collection: {
            productVariants: [
              {
                sku: "LANDER-GMT-BLUE",
                title: "Default Title",
                price: { amount: 1295, currencyCode: "USD" },
                product: { title: "Lander GMT", url: "/products/lander" },
              },
              {
                sku: "DP+SPORT-40",
                title: "Default Title",
                price: { amount: 990, currencyCode: "USD" },
                product: { title: "Sport", url: "/products/sport" },
              },
              {
                sku: "",
                title: "Default Title",
                price: { amount: 50, currencyCode: "USD" },
                product: { title: "Strap", url: "/products/strap" },
              },
            ],
          },
        },
      ],
    ]).replace(/"/g, "&quot;");
    const r = extract(
      doc(
        `<div data-events="${ev}"></div><script>Shopify.currency = {"active":"USD","rate":"1.0"};</script>`,
      ),
    );
    expect(r.items.map((i) => i.ref)).toEqual([
      "LANDER-GMT-BLUE",
      "DP+SPORT-40",
    ]);
    expect(r.shop_variants).toBe(3);
  });

  const card = (href: string, label: string, price: string) =>
    `<div class="card"><a href="${href}">Watch</a>${label ? `<div>${label}</div>` : ""}<span>${price}</span></div>`;

  it("NOMOS: 'Ref. 122 / 123' gives the reference in the link", () => {
    const r = extract(
      doc(
        card(
          "https://nomos-glashuette.com/en-ch/tangente/tangente-33-123",
          "Ref. 122 / 123",
          "CHF 2,000",
        ) +
          card(
            "https://nomos-glashuette.com/en-ch/tangente/tangente-33-champagne-150",
            "Ref. 150 / 151",
            "CHF 2,100",
          ),
      ),
    );
    expect(r.items.map((i) => i.ref)).toEqual(["123", "150"]);
  });

  it("a size in the link is not a reference; '895.00 USD' is a price", () => {
    const r = extract(
      doc(
        card(
          "https://santurcecollection.com/products/ocean-30-34mm",
          "",
          "895.00 USD",
        ) +
          card(
            "https://santurcecollection.com/products/ocean-ab1234",
            "",
            "995.00 USD",
          ),
      ),
    );
    expect(r.items.map((i) => [i.ref, i.price_text])).toEqual([
      ["AB1234", "995.00 USD"],
    ]);
  });

  it("WOOCS conversion marks every row converted", () => {
    const r = extract(
      doc(
        WOOCS +
          card("https://acme.com/p/ac-1001", "", "CHF 1,000.00") +
          card("https://acme.com/p/ac-1002", "", "CHF 1,100.00"),
      ),
    );
    expect(r.converted_page).toContain("EUR prices into CHF");
    expect(r.items.every((i) => i.converted)).toBe(true);
  });

  it("WooCommerce with only internal ids and prices shown: no references, not 'no prices'", () => {
    const li = (id: number) =>
      `<li><span data-gtm4wp_product_data='${JSON.stringify({ id, internal_id: id, sku: String(id), item_name: "W" })}'></span><span class="price"><span class="amount">CHF 1'140</span></span><a href="/p/${id}">W</a></li>`;
    const r = extract(doc(`<ul>${li(11)}${li(12)}${li(13)}</ul>`));
    expect(r.unreferenced_list).toBe(true);
    expect(r.unpriced_list).toBe(false);
  });
});
