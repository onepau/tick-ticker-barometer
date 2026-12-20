import { describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { insertWatchReference } from "@baromontres/shared";
import { createApp } from "../src/app.ts";
import { bookmarkletHref, capturePage } from "../src/bookmarklet.ts";
import { handleCaptureBatch, MAX_BATCH_ROWS } from "../src/capture.ts";
import { LISTING_EXTRACT_SRC } from "../src/listing.ts";
import { fakeR2, fixture, seededDb } from "./helpers.ts";

const extract = new Function(
  `${LISTING_EXTRACT_SRC}; return ttExtractListing;`,
)() as (doc: unknown) => {
  is_listing: boolean;
  unpriced_list: boolean;
  listed: number;
  items: {
    ref: string;
    price_text: string;
    name: string;
    product_url: string;
  }[];
  market: string;
  currency: string;
};

const LISTING_URL =
  "https://frederiqueconstant.com/watches/collection/men/men_classics/?v=1";
const NOW = new Date("2026-12-09T10:00:00Z");

function fcDb() {
  const t = seededDb();
  t.raw
    .prepare(
      `INSERT INTO brands (id, slug, name) VALUES (100, 'frederique-constant', 'Frédérique Constant')`,
    )
    .run();
  return t;
}
const rows = () => [
  {
    ref: "FC-200LB2C6",
    price_text: "CHF 895.00",
    name: "Classics Carree",
    product_url: "https://frederiqueconstant.com/p/1/",
    create: 1,
  },
  {
    ref: "FC-265S4C5",
    price_text: "CHF 995.00",
    name: "Classics Index",
    product_url: "https://frederiqueconstant.com/p/2/",
    create: 1,
  },
];
const payload = (over: object = {}) => ({
  url: LISTING_URL,
  html: "<html><body>listing</body></html>",
  market: "CH",
  rows: rows(),
  ...over,
});

describe("listing extraction (the bookmarklet's own code, run on a fixture DOM)", () => {
  const { document } = parseHTML(
    fixture("frederique-constant-listing-ch.html"),
  );
  const r = extract(document);

  it("reads reference, visible price, name and link of every card", () => {
    expect(r.is_listing).toBe(true);
    expect(r.items.map((i) => [i.ref, i.price_text])).toEqual([
      ["FC-200LB2C6", "CHF 895.00"],
      ["FC-265S4C5", "CHF 995.00"],
      ["FC-265S4C6", "CHF 895.00"],
      ["FC-SALE-1", "CHF 1,200.00"],
    ]);
    expect(
      r.items
        .filter((i) => (i as { on_sale?: boolean }).on_sale)
        .map((i) => i.ref),
    ).toEqual(["FC-SALE-1"]);
    expect(r.items[0]!.name).toBe("Classics Carree");
    expect(r.items[0]!.product_url).toBe(
      "https://frederiqueconstant.com/watches/collection/unisex/unisex_classics/unisex_classics_carree/fc-200lb2c6/",
    );
  });

  it("takes the market from the selected country and the currency from the prices", () => {
    expect(r.market).toBe("CH");
    expect(r.currency).toBe("CHF");
  });

  it("maps GB to UK", () => {
    const { document: d } = parseHTML(
      fixture("frederique-constant-listing-ch.html")
        .replace(" selected>", ">")
        .replace('value="GB"', 'value="GB" selected'),
    );
    expect(extract(d).market).toBe("UK");
  });

  it("falls back to JSON-LD Products when there is no gtm4wp data", () => {
    const ld = {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: [
        {
          "@type": "ListItem",
          item: {
            "@type": "Product",
            sku: "A-1",
            name: "One",
            url: "https://x/1",
            offers: { price: "100", priceCurrency: "CHF" },
          },
        },
        {
          "@type": "ListItem",
          item: {
            "@type": "Product",
            mpn: "B-2",
            name: "Two",
            offers: [{ price: 200, priceCurrency: "CHF" }],
          },
        },
      ],
    };
    const { document: d } = parseHTML(
      `<html><body><script type="application/ld+json">${JSON.stringify(ld)}</script></body></html>`,
    );
    const x = extract(d);
    expect(x.is_listing).toBe(true);
    expect(x.items.map((i) => [i.ref, i.price_text])).toEqual([
      ["A-1", "CHF 100"],
      ["B-2", "CHF 200"],
    ]);
  });

  it("is not a listing on a single product page", () => {
    const one = parseHTML(
      `<html><body><script type="application/ld+json">{"@type":"Product","sku":"A","offers":{"price":"1","priceCurrency":"CHF"}}</script></body></html>`,
    );
    expect(extract(one.document).is_listing).toBe(false);
    const withRelated = fixture("frederique-constant-listing-ch.html").replace(
      'class="archive woocommerce"',
      'class="single-product woocommerce"',
    );
    expect(extract(parseHTML(withRelated).document).is_listing).toBe(false);
  });

  it("the collapsed bookmarklet is valid JavaScript", () => {
    const code = decodeURIComponent(
      bookmarkletHref("https://prices.example.com"),
    ).replace(/^javascript:/, "");
    expect(() => new Function(code)).not.toThrow();
  });

  it("is inlined in the bookmarklet and the capture page offers the table", () => {
    expect(
      decodeURIComponent(bookmarkletHref("https://prices.example.com")),
    ).toContain("function ttExtractListing");
    expect(capturePage("https://prices.example.com")).toContain('id="lsave"');
  });
});

describe("listing extraction: JSON-LD Products with the reference in model (Girard-Perregaux)", () => {
  const { document } = parseHTML(fixture("girard-perregaux-listing-ch.html"));
  const r = extract(document);
  it("reads model as the reference, the JSON-LD price, and the market from the en-ch address", () => {
    expect(r.is_listing).toBe(true);
    expect(r.items.map((i) => [i.ref, i.price_text, i.name])).toEqual([
      ["81006-11-2010-1CM", "CHF 17700", "Laureato Fifty 36mm"],
      ["81006-11-3737-1CM", "CHF 17700", "Laureato Fifty 36mm"],
      ["81010-11-3684-1GM", "CHF 16000", "Laureato 42mm Aventurine"],
    ]);
    expect(r.market).toBe("CH");
    expect(r.currency).toBe("CHF");
  });
});

describe("listing extraction: a product list with no prices (Glashütte Original)", () => {
  // Shape of glashuette-original.com/fr/montres: a breadcrumb plus a CollectionPage
  // ItemList of names and links, no offers anywhere.
  const ld = (o: unknown) =>
    `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
  const base = "https://www.glashuette-original.com/fr/montres";
  const page = (items: number) =>
    `<html><head>${ld({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Accueil",
          item: "https://www.glashuette-original.com/fr",
        },
        { "@type": "ListItem", position: 2, name: "Montres", item: base },
        {
          "@type": "ListItem",
          position: 3,
          name: "Senator",
          item: `${base}/senator`,
        },
      ],
    })}${ld({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      mainEntity: {
        "@type": "ItemList",
        itemListElement: Array.from({ length: items }, (_, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: `Senator ${i}`,
          url: `${base}/senator/senator-1-36-24-06-02-6${i}`,
        })),
      },
    })}</head><body></body></html>`;

  it("flags the page as an unpriced list, so the bookmarklet doesn't ask for a reference", () => {
    const r = extract(parseHTML(page(3)).document);
    expect(r.is_listing).toBe(false);
    expect(r.unpriced_list).toBe(true);
    expect(r.listed).toBe(3);
  });

  it("does not count breadcrumbs as a list", () => {
    const r = extract(parseHTML(page(0)).document);
    expect(r.unpriced_list).toBe(false);
    expect(r.listed).toBe(0);
  });

  it("leaves priced listings alone", () => {
    const r = extract(
      parseHTML(fixture("girard-perregaux-listing-ch.html")).document,
    );
    expect(r.unpriced_list).toBe(false);
  });

  it("the bookmarklet stops with a notice on an unpriced list", () => {
    expect(
      decodeURIComponent(bookmarkletHref("https://prices.example.com")),
    ).toContain("shows no prices");
  });
});

describe("handleCaptureBatch", () => {
  it("skips rows whose reference is inactive (left out) and saves the rest", async () => {
    const t = fcDb();
    await insertWatchReference(t.d1, {
      brand_id: 100,
      slug: "frederique-constant/fc-200lb2c6",
      ref_code: "FC-200LB2C6",
      name: "Classics Carree",
    });
    t.raw
      .prepare(
        `UPDATE watch_references SET active = 0 WHERE ref_code = 'FC-200LB2C6'`,
      )
      .run();
    const dry = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      payload({ dry_run: 1 }),
      NOW,
    );
    if (!dry.ok) throw new Error(dry.error);
    expect(dry.rows[0]).toMatchObject({
      ref: "FC-200LB2C6",
      ok: false,
      left_out: true,
    });
    const r = await handleCaptureBatch(t.d1, fakeR2().bucket, payload(), NOW);
    if (!r.ok) throw new Error(r.error);
    expect(r).toMatchObject({ saved: 1, failed: 1 });
    expect(
      t.raw
        .prepare(
          `SELECT COUNT(*) AS n FROM price_snapshots s JOIN watch_references r ON r.id = s.reference_id WHERE r.ref_code = 'FC-200LB2C6'`,
        )
        .get(),
    ).toEqual({ n: 0 });
  });

  it("stores the listing address without analytics parameters", async () => {
    const t = fcDb();
    const r = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      payload({ url: `${LISTING_URL}&_gl=1*abc*_ga*MTIz&utm_source=news` }),
      NOW,
    );
    if (!r.ok) throw new Error(r.error);
    const urls = t.raw
      .prepare(`SELECT DISTINCT source_url FROM price_snapshots`)
      .all();
    expect(urls).toEqual([{ source_url: LISTING_URL }]);
    const notes = t.raw
      .prepare(
        `SELECT notes FROM watch_references WHERE ref_code = 'FC-265S4C5'`,
      )
      .get() as { notes: string };
    expect(notes.notes).not.toContain("_gl");
  });

  it("records one snapshot per row, adds unknown references, stores the page once", async () => {
    const t = fcDb();
    const r2 = fakeR2();
    await insertWatchReference(t.d1, {
      brand_id: 100,
      slug: "frederique-constant/fc-200lb2c6",
      ref_code: "FC-200LB2C6",
      name: "Classics Carree",
    });
    const r = await handleCaptureBatch(t.d1, r2.bucket, payload(), NOW);
    if (!r.ok) throw new Error(r.error);
    expect(r).toMatchObject({
      saved: 2,
      failed: 0,
      market: "CH",
      currency: "CHF",
      dry_run: false,
    });
    expect(r.rows.map((x) => [x.ref, x.ok, x.new ?? false])).toEqual([
      ["FC-200LB2C6", true, false],
      ["FC-265S4C5", true, true],
    ]);
    expect(r2.objects.size).toBe(1);
    const snaps = t.raw
      .prepare(
        `SELECT amount_minor, source_url, method, source, evidence_key FROM price_snapshots ORDER BY id`,
      )
      .all();
    expect(snaps).toEqual([
      {
        amount_minor: 89_500,
        source_url: LISTING_URL,
        method: "manual",
        source: "brand:frederiqueconstant.com",
        evidence_key: r.evidence_key,
      },
      {
        amount_minor: 99_500,
        source_url: LISTING_URL,
        method: "manual",
        source: "brand:frederiqueconstant.com",
        evidence_key: r.evidence_key,
      },
    ]);
    expect(
      t.raw
        .prepare(
          `SELECT name FROM watch_references WHERE ref_code = 'FC-265S4C5'`,
        )
        .get(),
    ).toEqual({ name: "Classics Index" });
    const body = r2.objects.get(r.evidence_key!)!.body;
    expect(body).toContain("listing</body>");
    expect(body).toContain("https://frederiqueconstant.com/p/2/");
  });

  it("an unknown reference without create is refused for that row only", async () => {
    const t = fcDb();
    const r = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      payload({ rows: rows().map((x) => ({ ...x, create: 0 })) }),
      NOW,
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.saved).toBe(0);
    expect(r.rows[0]!.error).toMatch(/not registered/);
    expect(
      t.raw.prepare(`SELECT COUNT(*) AS n FROM price_snapshots`).get(),
    ).toEqual({ n: 0 });
  });

  it("a bad row does not block the good ones", async () => {
    const t = fcDb();
    const bad = [
      { ref: "FC-BAD", price_text: "no price here", name: "X", create: 1 },
      { ref: "FC-GBP", price_text: "£ 500.00", name: "Y", create: 1 },
      { ref: "", price_text: "CHF 1.00", name: "Z", create: 1 },
      { ref: "FC-NONAME", price_text: "CHF 5.00", create: 1 },
    ];
    const r = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      payload({ rows: [...bad, ...rows()] }),
      NOW,
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.saved).toBe(2);
    expect(r.failed).toBe(4);
    expect(r.rows.filter((x) => x.ok).map((x) => x.ref)).toEqual([
      "FC-200LB2C6",
      "FC-265S4C5",
    ]);
    expect(
      t.raw.prepare(`SELECT COUNT(*) AS n FROM price_snapshots`).get(),
    ).toEqual({ n: 2 });
    expect(
      t.raw
        .prepare(
          `SELECT COUNT(*) AS n FROM watch_references WHERE ref_code IN ('FC-BAD','FC-GBP','FC-NONAME')`,
        )
        .get(),
    ).toEqual({ n: 0 });
  });

  it("a dry run reports which rows are new and writes nothing", async () => {
    const t = fcDb();
    const r2 = fakeR2();
    await insertWatchReference(t.d1, {
      brand_id: 100,
      slug: "frederique-constant/fc-200lb2c6",
      ref_code: "FC-200LB2C6",
      name: "Classics Carree",
    });
    const r = await handleCaptureBatch(
      t.d1,
      r2.bucket,
      payload({ dry_run: 1, rows: rows().map((x) => ({ ...x, create: 0 })) }),
      NOW,
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.rows.map((x) => [x.ref, x.ok, !!x.new])).toEqual([
      ["FC-200LB2C6", true, false],
      ["FC-265S4C5", true, true],
    ]);
    expect(r2.objects.size).toBe(0);
    expect(
      t.raw.prepare(`SELECT COUNT(*) AS n FROM price_snapshots`).get(),
    ).toEqual({ n: 0 });
  });

  it("refuses more than the cap, other hosts, and a missing market", async () => {
    const t = fcDb();
    const many = Array.from({ length: MAX_BATCH_ROWS + 1 }, (_, i) => ({
      ref: `FC-${i}`,
      price_text: "CHF 1.00",
      name: "n",
      create: 1,
    }));
    expect(
      await handleCaptureBatch(
        t.d1,
        fakeR2().bucket,
        payload({ rows: many }),
        NOW,
      ),
    ).toMatchObject({ ok: false, status: 413 });
    expect(
      await handleCaptureBatch(
        t.d1,
        fakeR2().bucket,
        payload({ url: "https://example.com/x" }),
        NOW,
      ),
    ).toMatchObject({ ok: false, status: 409, error: "unknown_site" });
    expect(
      await handleCaptureBatch(
        t.d1,
        fakeR2().bucket,
        payload({ market: null }),
        NOW,
      ),
    ).toMatchObject({ ok: false, status: 400 });
    const full = Array.from({ length: MAX_BATCH_ROWS }, (_, i) => ({
      ref: `FC-${i}`,
      price_text: "CHF 1.00",
      name: "n",
      create: 1,
    }));
    const ok = await handleCaptureBatch(
      t.d1,
      fakeR2().bucket,
      payload({ rows: full }),
      NOW,
    );
    expect(ok).toMatchObject({ ok: true, saved: MAX_BATCH_ROWS });
  });
});

describe("POST /api/capture/batch", () => {
  const TOKEN = "t".repeat(20);
  const call = (
    t: ReturnType<typeof fcDb>,
    headers: Record<string, string>,
    body: unknown,
  ) =>
    createApp().request(
      "/api/capture/batch",
      {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      },
      { DB: t.d1, EVIDENCE: fakeR2().bucket, CAPTURE_TOKEN: TOKEN } as never,
    );

  it("needs the capture token", async () => {
    const t = fcDb();
    expect((await call(t, {}, payload())).status).toBe(401);
    expect(
      (
        await call(
          t,
          { authorization: "Bearer wrong-wrong-wrong-wrong" },
          payload(),
        )
      ).status,
    ).toBe(401);
    expect(
      t.raw.prepare(`SELECT COUNT(*) AS n FROM price_snapshots`).get(),
    ).toEqual({ n: 0 });
  });

  it("saves with the token and answers per row", async () => {
    const t = fcDb();
    const res = await call(t, { authorization: `Bearer ${TOKEN}` }, payload());
    expect(res.status).toBe(201);
    const j = (await res.json()) as {
      ok: boolean;
      saved: number;
      rows: unknown[];
    };
    expect(j).toMatchObject({ ok: true, saved: 2 });
    expect(j.rows).toHaveLength(2);
  });
});

describe("capture page script", () => {
  function run(items: object[], fetchImpl: () => Promise<unknown>) {
    const html = capturePage("https://prices.example.com");
    const script = html.match(/<script>([\s\S]*)<\/script>/)![1]!;
    const { document } = parseHTML(
      html.replace(/<script>[\s\S]*<\/script>/, ""),
    );
    // linkedom keeps checked/value as attributes only; give the elements the live properties a browser has.
    const inputProto = Object.getPrototypeOf(document.createElement("input"));
    Object.defineProperty(inputProto, "checked", {
      configurable: true,
      get(this: Element) {
        return this.hasAttribute("checked");
      },
      set(this: Element, v: boolean) {
        if (v) this.setAttribute("checked", "");
        else this.removeAttribute("checked");
      },
    });
    const selectProto = Object.getPrototypeOf(document.createElement("select"));
    Object.defineProperty(selectProto, "value", {
      configurable: true,
      get(this: Element) {
        return this.getAttribute("data-v") ?? "";
      },
      set(this: Element, v: string) {
        this.setAttribute("data-v", v);
      },
    });
    const listeners: Record<string, (ev: unknown) => void> = {};
    const win = {
      opener: null,
      addEventListener: (t: string, f: (ev: unknown) => void) =>
        (listeners[t] = f),
    };
    new Function("document", "window", "localStorage", "fetch", script)(
      document,
      win,
      { getItem: () => "tok", setItem() {} },
      fetchImpl,
    );
    listeners.message!({
      source: win.opener,
      data: {
        type: "tt-capture",
        payload: {
          kind: "listing",
          url: LISTING_URL,
          html: "<p>x</p>",
          market: "CH",
          items,
        },
      },
    });
    return document;
  }
  const items = [
    { ref: "A", name: "a", price_text: "CHF 1000.00", product_url: "" },
    {
      ref: "S",
      name: "s",
      price_text: "CHF 2000.00",
      product_url: "",
      on_sale: true,
    },
  ];
  const ok = (body: object) =>
    Promise.resolve({ status: 200, json: () => Promise.resolve(body) });

  it("starts sale rows unticked with a note", () => {
    const d = run(items, () => ok({ ok: true, rows: [] }));
    expect(
      (d.getElementById("c0") as unknown as { checked: boolean }).checked,
    ).toBe(true);
    expect(
      (d.getElementById("c1") as unknown as { checked: boolean }).checked,
    ).toBe(false);
    expect(d.getElementById("lt")!.textContent).toContain("sale – check");
  });

  it("disables Save while sending and after a save, and re-enables on a network error", async () => {
    let calls = 0;
    const d = run(items, () => {
      calls++;
      return calls === 2
        ? Promise.reject(new Error("offline"))
        : ok({ ok: true, saved: 1, failed: 0, rows: [{ ref: "A", ok: true }] });
    });
    const btn = d.getElementById("lsave") as unknown as {
      disabled: boolean;
      textContent: string;
      click(): void;
    };
    (d.getElementById("lmarket") as unknown as { value: string }).value = "CH";
    btn.click();
    expect(btn.disabled).toBe(true);
    await new Promise((r) => setTimeout(r, 20));
    expect(btn.disabled).toBe(false);
    btn.click();
    btn.click();
    await new Promise((r) => setTimeout(r, 20));
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toContain("reload the brand page");
  });
});

describe("capture page: brand picker for a new site", () => {
  type B = { slug: string; name: string; website: string };
  const BR: B[] = [
    { slug: "norqain", name: "NORQAIN", website: "norqain.com" },
    { slug: "nomos", name: "NOMOS Glashütte", website: "nomos-glashuette.com" },
    { slug: "nodus", name: "Nodus", website: "noduswatches.com" },
  ];
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  function page() {
    const html = capturePage("https://prices.example.com");
    const script = html.match(/<script>([\s\S]*)<\/script>/)![1]!;
    const { document } = parseHTML(html.replace(/<script>[\s\S]*<\/script>/, ""));
    const proto = Object.getPrototypeOf(document.createElement("input"));
    Object.defineProperty(proto, "checked", {
      configurable: true,
      get(this: Element) { return this.hasAttribute("checked"); },
      set(this: Element, v: boolean) { if (v) this.setAttribute("checked", ""); else this.removeAttribute("checked"); },
    });
    const elProto = Object.getPrototypeOf(Object.getPrototypeOf(proto));
    if (!elProto.focus) elProto.focus = function () {};
    /* A short query answers slowly, a longer one fast: the slow answer arrives last. */
    const fetchImpl = (u: string) => {
      const q = decodeURIComponent(String(u).split("q=")[1] ?? "").toLowerCase();
      const brands = BR.filter((b) => b.name.toLowerCase().includes(q));
      return sleep(q.length < 2 ? 120 : 10).then(() => ({ json: () => Promise.resolve({ ok: true, brands }) }));
    };
    new Function("document", "window", "localStorage", "fetch", script)(
      document,
      { opener: null, addEventListener() {} },
      { getItem: () => "tok", setItem() {} },
      fetchImpl,
    );
    const $ = (id: string) => document.getElementById(id)!;
    const type = (v: string) => { ($("sq") as HTMLInputElement).value = v; $("sq").dispatchEvent(new document.defaultView!.Event("input")); };
    const rows = () => [...$("spick").querySelectorAll("button")] as unknown as HTMLElement[];
    return { document, $, type, rows };
  }

  it("lists matches as buttons; one click picks the brand, and a slower earlier answer does not undo it", async () => {
    const { document, $, type, rows } = page();
    type("n");
    await sleep(60);
    type("no");
    await sleep(220);
    expect(rows().map((r) => r.textContent)).toEqual([
      "NORQAIN (norqain.com)",
      "NOMOS Glashütte (nomos-glashuette.com)",
      "Nodus (noduswatches.com)",
    ]);
    rows()[1]!.dispatchEvent(new document.defaultView!.Event("click"));
    expect($("schosen").textContent).toBe("Brand: NOMOS Glashütte (nomos-glashuette.com)");
    expect(rows()[1]!.getAttribute("aria-selected")).toBe("true");
    await sleep(200);
    expect($("schosen").textContent).toContain("NOMOS");
    ($("sok") as HTMLInputElement).checked = true;
    $("sgo").dispatchEvent(new document.defaultView!.Event("click"));
    expect(($("brand") as HTMLInputElement).value).toBe("nomos");
    expect(($("site") as HTMLElement).hasAttribute("hidden")).toBe(true);
  });

  it("asks for a pick when none was clicked, and typing again clears the pick", async () => {
    const { document, $, type, rows } = page();
    type("nod");
    await sleep(200);
    ($("sok") as HTMLInputElement).checked = true;
    $("sgo").dispatchEvent(new document.defaultView!.Event("click"));
    expect($("out").textContent).toContain("Pick the brand first");
    rows()[0]!.dispatchEvent(new document.defaultView!.Event("click"));
    expect($("schosen").textContent).toContain("Nodus");
    type("nor");
    expect($("schosen").textContent).toBe("");
  });
});
