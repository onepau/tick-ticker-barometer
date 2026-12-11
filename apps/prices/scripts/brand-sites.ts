/**
 * Brand site check: for every listed brand that is not known to be dead, find its
 * website and look at the home page once, to tell Paul which brands have a live
 * site and which show signs of an online shop (where prices are likely).
 *
 * Website, in order: brands.website; Wikidata P856 for brands.wikidata_id;
 * a Wikidata search by name whose description mentions watches; a guess
 * (<slug>.com, <slug>.ch). Search and guess results are marked for checking.
 *
 * Etiquette as for the price tracker: the Worker's PoliteFetcher (honest user
 * agent, robots.txt obeyed, >= 3 s per domain, a 403 is never retried), one
 * home page per site, no retries on connection errors. Writes nothing to D1/R2.
 *
 *   wrangler d1 execute baromontres --remote --json --command "SELECT id, slug, name, status, hq_country, website, wikidata_id FROM brands WHERE hidden_reason IS NULL AND merged_into_id IS NULL AND (status IS NULL OR status <> 'dead')" > brands.json
 *   node scripts/brand-sites.ts brands.json brand-sites.csv
 */
import { readFileSync, writeFileSync } from "node:fs";
import { PoliteFetcher, USER_AGENT } from "../src/polite-fetch.ts";

interface Brand {
  id: number;
  slug: string;
  name: string;
  status: string | null;
  hq_country: string | null;
  website: string | null;
  wikidata_id: string | null;
}

const [, , inFile, outFile] = process.argv;
if (!inFile || !outFile)
  throw new Error("usage: node scripts/brand-sites.ts brands.json out.csv");
const raw = JSON.parse(readFileSync(inFile, "utf8"));
const brands: Brand[] =
  Array.isArray(raw) && raw[0]?.results ? raw[0].results : raw;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const timedFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: AbortSignal.timeout(20_000) });

// ---- Wikidata (one request a second) ----
let wdLast = 0;
async function wd(params: Record<string, string>): Promise<any> {
  const wait = wdLast + 1000 - Date.now();
  if (wait > 0) await sleep(wait);
  wdLast = Date.now();
  const u = new URL("https://www.wikidata.org/w/api.php");
  for (const [k, v] of Object.entries({ format: "json", ...params }))
    u.searchParams.set(k, v);
  try {
    const r = await timedFetch(u, { headers: { "User-Agent": USER_AGENT } });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}
const WATCH_WORDS =
  /\b(watch|watches|watchmak|horolog|clock|chronomet|montre|horlog|uhr|uhren|orolog|reloj)/i;
function officialSite(entity: any): string | null {
  const c = entity?.claims?.P856;
  if (!c?.length) return null;
  const pref =
    c.find((x: any) => x.rank === "preferred") ??
    c.find((x: any) => x.rank !== "deprecated");
  return pref?.mainsnak?.datavalue?.value ?? null;
}
async function wikidataSites(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 50) {
    const j = await wd({
      action: "wbgetentities",
      ids: ids.slice(i, i + 50).join("|"),
      props: "claims",
    });
    for (const [id, e] of Object.entries<any>(j?.entities ?? {})) {
      const s = officialSite(e);
      if (s) out.set(id, s);
    }
  }
  return out;
}
async function wikidataSearch(
  name: string,
): Promise<{ id: string; site: string; label: string } | null> {
  const j = await wd({
    action: "wbsearchentities",
    search: name,
    language: "en",
    type: "item",
    limit: "7",
  });
  const hits = (j?.search ?? []).filter((h: any) =>
    WATCH_WORDS.test(h.description ?? ""),
  );
  if (!hits.length) return null;
  const ents = await wd({
    action: "wbgetentities",
    ids: hits.map((h: any) => h.id).join("|"),
    props: "claims",
  });
  for (const h of hits) {
    const s = officialSite(ents?.entities?.[h.id]);
    if (s) return { id: h.id, site: s, label: `${h.label} – ${h.description}` };
  }
  return null;
}

// ---- Home page check ----
const fetcher = new PoliteFetcher({
  fetch: timedFetch,
  maxRetries: 0,
  maxBackoffMs: 15_000,
});
const PARKED =
  /(domain (is|may be) for sale|buy this domain|this domain is for sale|sedo\.com|dan\.com|hugedomains|afternic|parkingcrew|bodis\.com|domain parking|godaddy\.com\/domainsearch)/i;
const PLATFORMS: [string, RegExp][] = [
  ["Shopify", /cdn\.shopify\.com|Shopify\.theme/],
  ["WooCommerce", /woocommerce/i],
  ["Magento", /Magento_|mage\/cookies|data-mage-init/],
  ["Salesforce Commerce", /demandware|dwanalytics/i],
  ["BigCommerce", /bigcommerce/i],
  ["PrestaShop", /prestashop/i],
  ["Shopware", /shopware/i],
  ["Wix stores", /wixstores|wix-ecommerce/i],
  ["Squarespace commerce", /squarespace-commerce|sqs-add-to-cart/i],
];
const CART =
  /(add to (cart|bag|basket)|ajouter au panier|in den warenkorb|aggiungi al carrello|añadir al carrito|\/cart\b|\/checkout\b|\/panier\b|\/warenkorb\b|shopping[- ]bag|mini-?cart)/i;
const PRICE =
  /(?:CHF|EUR|GBP|USD|€|£|\$)\s?\d{2,3}(?:[’'., ]?\d{3})+(?:[.,]\d{2}|[.,]–|[.,]-)?|\d{2,3}(?:[’'., ]?\d{3})+(?:[.,]\d{2})?\s?(?:CHF|€|EUR)/g;

interface Check {
  result:
    | "live"
    | "parked"
    | "blocked"
    | "not found"
    | "unreachable"
    | "error"
    | "not a watch site?";
  final: string;
  shop: string;
  prices: number;
  note: string;
}
function hostOf(u: string): string {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
const fold = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
/** The brand's name (without spaces or accents) appears on the page. */
function namedOn(name: string, text: string): boolean {
  const n = fold(name);
  return n.length >= 2 && fold(text).includes(n);
}

/** Title, meta content and alt texts: where a logo-only brand name usually is. */
const labels = (html: string) =>
  [...html.matchAll(/<title[^>]*>([^<]*)<|\b(?:content|alt|aria-label)="([^"]{1,200})"/gi)]
    .map((m) => m[1] ?? m[2])
    .join(" ");

async function check(site: string, requireWatch: boolean, brandName = ""): Promise<Check> {
  let url = site.trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  url = url.replace(/^http:/i, "https:");
  const r = await fetcher.get(url);
  if (r.status === "ok") {
    const html = r.html;
    const text = html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ");
    const platforms = PLATFORMS.filter(([, re]) => re.test(html)).map(
      ([n]) => n,
    );
    const cart = CART.test(html);
    const ldOffers = /"@type"\s*:\s*"Offer"|"offers"\s*:/.test(html);
    const prices = (text.match(PRICE) ?? []).length;
    const shop = [
      ...platforms,
      cart ? "cart" : "",
      ldOffers ? "offers data" : "",
    ]
      .filter(Boolean)
      .join(", ");
    const moved =
      hostOf(r.finalUrl) && hostOf(r.finalUrl) !== hostOf(url)
        ? `redirects to ${hostOf(r.finalUrl)}`
        : "";
    if (PARKED.test(text) && !cart)
      return {
        result: "parked",
        final: r.finalUrl,
        shop: "",
        prices: 0,
        note: moved,
      };
    if (requireWatch && (!WATCH_WORDS.test(text) || (brandName && !namedOn(brandName, text + " " + labels(html)))))
      return {
        result: "not a watch site?",
        final: r.finalUrl,
        shop,
        prices,
        note: moved,
      };
    return { result: "live", final: r.finalUrl, shop, prices, note: moved };
  }
  if (r.status === "blocked")
    return {
      result: "blocked",
      final: "",
      shop: "",
      prices: 0,
      note: r.message,
    };
  if (r.status === "not_found")
    return {
      result: "not found",
      final: r.finalUrl,
      shop: "",
      prices: 0,
      note: `HTTP ${r.httpStatus}`,
    };
  if (r.status === "disallowed" && /unreachable/.test(r.message))
    return {
      result: "unreachable",
      final: "",
      shop: "",
      prices: 0,
      note: r.message.replace(/^robots\.txt unreachable: /, ""),
    };
  return {
    result: "error",
    final: "",
    shop: "",
    prices: 0,
    note: "message" in r ? r.message : "",
  };
}

// ---- Main ----
const t0 = Date.now();
const ids = brands.map((b) => b.wikidata_id).filter((x): x is string => !!x);
console.error(`${brands.length} brands; Wikidata sites for ${ids.length} ids…`);
const wdSites = await wikidataSites(ids);

interface Row extends Brand {
  site: string;
  source: string;
  check?: Check;
  tried: string;
}
const rows: Row[] = [];
let searched = 0;
for (const b of brands) {
  let site = b.website ?? "";
  let source = site ? "registry" : "";
  if (!site && b.wikidata_id && wdSites.has(b.wikidata_id)) {
    site = wdSites.get(b.wikidata_id)!;
    source = "wikidata";
  }
  if (!site && !b.wikidata_id) {
    const hit = await wikidataSearch(b.name);
    searched++;
    if (searched % 50 === 0) console.error(`  searched ${searched}…`);
    if (hit) {
      site = hit.site;
      source = `wikidata search (${hit.id}: ${hit.label.slice(0, 80)})`;
    }
  }
  rows.push({ ...b, site, source, tried: "" });
}
console.error(
  `sites from registry/Wikidata: ${rows.filter((r) => r.site).length}; checking home pages…`,
);

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  let i = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) {
        const t = items[i++]!;
        await fn(t);
        if (++done % 50 === 0)
          console.error(`  checked ${done}/${items.length}…`);
      }
    }),
  );
}
await pool(rows, 12, async (row) => {
  if (row.site) {
    const searchHit = row.source.startsWith("wikidata search");
    row.check = await check(row.site, searchHit, searchHit ? row.name : "");
    row.tried = row.site;
    return;
  }
  const base = row.slug.replace(/[^a-z0-9]/g, "");
  if (!base) return;
  const tried: string[] = [];
  const guesses = [`${base}.com`, `${base}.ch`, `${base}watches.com`];
  if (row.slug.includes("-")) guesses.push(`${row.slug}.com`);
  let last: Check | undefined;
  for (const g of guesses) {
    for (const host of [g, `www.${g}`]) {
      tried.push(host);
      const c = await check(host, true, row.name);
      last = c;
      if (c.result === "live" || c.result === "blocked") {
        row.site = host;
        row.source = "guess";
        row.check = c;
        row.tried = tried.join(" ");
        return;
      }
      if (c.result !== "unreachable" && c.result !== "error") break;
    }
  }
  row.tried = tried.join(" ");
  if (last?.result === "not a watch site?")
    row.tried += ` (last: ${last.final} shows no watch words or brand name)`;
});

const order = (r: Row) => {
  const c = r.check;
  if (!c) return 9;
  if (c.result === "live" && (c.shop || c.prices >= 2)) return 0;
  if (c.result === "live") return 1;
  if (c.result === "blocked") return 2;
  if (c.result === "not a watch site?") return 3;
  return 4;
};
rows.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
const q = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const header = [
  "name",
  "slug",
  "status",
  "country",
  "result",
  "shop_signals",
  "prices_on_home_page",
  "website",
  "website_source",
  "final_url",
  "note",
  "tried",
];
const lines = [header.join(",")].concat(
  rows.map((r) =>
    [
      r.name,
      r.slug,
      r.status ?? "",
      r.hq_country ?? "",
      r.check?.result ?? "no website found",
      r.check?.shop ?? "",
      r.check?.prices ?? "",
      r.site,
      r.source,
      r.check?.final ?? "",
      r.check?.note ?? "",
      r.tried,
    ]
      .map(q)
      .join(","),
  ),
);
writeFileSync(outFile, lines.join("\n") + "\n");
const tally: Record<string, number> = {};
for (const r of rows) {
  const k = r.check
    ? r.check.result +
      (r.check.result === "live" && (r.check.shop || r.check.prices >= 2)
        ? " + shop signs"
        : "")
    : "no website found";
  tally[k] = (tally[k] ?? 0) + 1;
}
console.error(
  JSON.stringify(
    {
      minutes: Math.round((Date.now() - t0) / 60000),
      requests: fetcher.log.length,
      tally,
    },
    null,
    1,
  ),
);
