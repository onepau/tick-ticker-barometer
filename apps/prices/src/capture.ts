// Manual capture from Paul's bookmarklet (POST /api/capture). Paul opens a brand
// page himself (rolex.com, panerai.com, breguet.com, blancpain.com: sites that block automated requests), clicks
// the bookmarklet, checks the reference and price it read, and sends them with a
// copy of the page HTML. Nothing here fetches a brand page.
//
// Stored as method 'manual', source 'brand:<domain>'. A reference must already be
// in watch_references unless the request says create=1 with a brand and a name.

import {
  finishCaptureRun,
  insertPriceSnapshots,
  refCodeVariants,
  type NewPriceSnapshot,
  findReferenceByCode,
  insertPriceSnapshot,
  insertWatchReference,
  normaliseRefCode,
  slugifyReference,
  sourceKey,
  startCaptureRun,
  upsertPriceSource,
  LISTED_BRAND,
  type MarketCode,
  type PriceStatus,
} from "@baromontres/shared";
import { MARKET_CURRENCY } from "./adapters/types.ts";
import { evidenceKey, putEvidence } from "./evidence.ts";
import { parsePrice } from "./parse.ts";

/** Brand sites the bookmarklet may be used on, mapped to registry brand slugs. */
export const MANUAL_HOSTS: Record<string, string> = {
  "www.rolex.com": "rolex",
  "www.panerai.com": "panerai",
  // Captured through Bucherer; a manual capture here makes those prices countable.
  "www.breguet.com": "breguet",
  "www.blancpain.com": "blancpain",
  // Both answer an automated visit with a Cloudflare challenge (HTTP 403, 9 Dec 2026).
  // Whether they show prices to a person is for Paul to confirm; nothing is captured
  // until he uses the bookmarklet there.
  "www.frederiqueconstant.com": "frederique-constant",
  "www.favreleuba.com": "favre-leuba",
  // Frédérique Constant serves its shop without www (Paul, 9 Dec 2026); accept both forms.
  "frederiqueconstant.com": "frederique-constant",
  "favreleuba.com": "favre-leuba",
  // Girard-Perregaux (9 Dec 2026): JSON-LD Product gives the reference as "model".
  "www.girard-perregaux.com": "girard-perregaux",
  "girard-perregaux.com": "girard-perregaux",
};

export const MAX_HTML_BYTES = 8 * 1024 * 1024;

/** Lower-case host without one leading "www.". */
export function normaliseHost(host: string): string {
  const h = host.trim().toLowerCase().replace(/\.$/, "");
  return h.startsWith("www.") ? h.slice(4) : h;
}

/** Host of a stored brand website ("https://www.x.com/", "x.com"), normalised; null if unusable. */
function websiteHost(website: string): string | null {
  const w = website.trim();
  if (!w) return null;
  try {
    return normaliseHost(new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(w) ? w : `https://${w}`).hostname) || null;
  } catch {
    return null;
  }
}

const MANUAL_BY_HOST = new Map(Object.entries(MANUAL_HOSTS).map(([h, slug]) => [normaliseHost(h), slug]));

export type CaptureBrandResolution =
  | { ok: true; slug: string; via: "manual_hosts" | "confirmed_host" | "brand_website" }
  | { ok: false; reason: "unknown" | "ambiguous" | "retailer" };

/** True when the host is a retailer we record prices from (price_sources 'retailer:<host>'). */
export async function isRetailerHost(db: D1Database, host: string): Promise<boolean> {
  const h = normaliseHost(host);
  const row = await db
    .prepare(`SELECT 1 AS x FROM price_sources WHERE source IN (?, ?) LIMIT 1`)
    .bind(`retailer:${h}`, `retailer:www.${h}`)
    .first();
  return row !== null;
}

/**
 * Which brand a page host belongs to, in order: MANUAL_HOSTS, brand_capture_hosts
 * (confirmed by Paul), then brands.website of a listed brand (exact host, no suffix
 * match; a merged brand counts as its target; two brands on one host is "ambiguous").
 * A retailer host is never a brand site. Tables or columns that a migration has not
 * created yet count as empty.
 */
export async function resolveCaptureBrand(db: D1Database, rawHost: string): Promise<CaptureBrandResolution> {
  const host = normaliseHost(rawHost);
  if (await isRetailerHost(db, host)) return { ok: false, reason: "retailer" };
  const manual = MANUAL_BY_HOST.get(host);
  if (manual) return { ok: true, slug: manual, via: "manual_hosts" };

  try {
    const row = await db
      .prepare(
        `SELECT b.slug FROM brand_capture_hosts h JOIN brands b ON b.id = h.brand_id
          WHERE h.host = ? AND b.hidden_reason IS NULL AND b.merged_into_id IS NULL`,
      )
      .bind(host)
      .first<{ slug: string }>();
    if (row) return { ok: true, slug: row.slug, via: "confirmed_host" };
  } catch {
    // migration 0019 not applied: no confirmed hosts
  }

  try {
    const { results } = await db
      .prepare(
        `SELECT b.website AS website, COALESCE(t.id, b.id) AS id, COALESCE(t.slug, b.slug) AS slug
           FROM brands b
           LEFT JOIN brands t ON t.id = b.merged_into_id AND t.hidden_reason IS NULL AND t.merged_into_id IS NULL
          WHERE b.website IS NOT NULL AND b.website <> ''
            AND ((b.hidden_reason IS NULL AND b.merged_into_id IS NULL) OR t.id IS NOT NULL)`,
      )
      .all<{ website: string; id: number; slug: string }>();
    const hits = new Map<number, string>();
    for (const r of results) if (websiteHost(r.website) === host) hits.set(r.id, r.slug);
    if (hits.size === 1) return { ok: true, slug: [...hits.values()][0]!, via: "brand_website" };
    if (hits.size > 1) return { ok: false, reason: "ambiguous" };
  } catch {
    // brands.hidden_reason / merged_into_id missing (migration 0018): no website matching
  }
  return { ok: false, reason: "unknown" };
}

export interface ConfirmSite {
  brand?: string;
  official?: boolean;
  /** Second confirmation, needed when the host does not look like the brand's name. */
  unlike_name?: boolean;
}

/** True when the host carries the brand's slug or a word of 4+ letters from its name. */
export function hostLooksLikeBrand(host: string, slug: string, name: string): boolean {
  const flat = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
  const h = flat(normaliseHost(host).split(".").slice(0, -1).join("") || host);
  if (flat(slug).length >= 3 && h.includes(flat(slug))) return true;
  const words = `${name} ${slug.replace(/-/g, " ")}`.toLowerCase().normalize("NFKD").split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  return words.some((w) => h.includes(w));
}

/**
 * Prices the shop converted for the visitor, read from the page copy: Shopify
 * Markets (Shopify.currency rate other than 1) or the WooCommerce currency switcher
 * WOOCS (current currency other than the shop's default). "" when none is found.
 */
export function pageConversion(html: string): string {
  const sh = /Shopify\.currency\s*=\s*(\{[^}]*\})/.exec(html);
  if (sh?.[1]) {
    try {
      const c = JSON.parse(sh[1]) as { active?: string; rate?: string | number };
      const r = Number(c.rate);
      if (r > 0 && Math.abs(r - 1) > 1e-6) return `Shopify converts this shop's prices into ${c.active ?? "another currency"} (rate ${r})`;
    } catch {
      /* not JSON: ignore */
    }
  }
  const cur = /woocs_current_currency\s*=\s*\{"name":"([A-Z]{3})"/.exec(html);
  const def = /woocs_default_currency\s*=\s*\{"name":"([A-Z]{3})"/.exec(html);
  if (cur && def && cur[1] !== def[1]) return `the shop's currency switcher converts its ${def[1]} prices into ${cur[1]}`;
  return "";
}

/**
 * The address names one country's store but Paul chose another market (Movado run
 * 87: /us/en/ saved as CH): the shop converts its prices for the visitor. A page that
 * shows two currencies at once is caught by the reader, row by row.
 */
export function marketConflict(url: string, market: MarketCode, chosen: boolean): string {
  const fromUrl = marketFromUrl(url);
  return chosen && fromUrl && fromUrl !== market ? `the address is the shop for ${fromUrl}, but the market chosen is ${market}` : "";
}

type SiteResult =
  | { ok: true; slug: string }
  | { ok: false; status: number; error: string; host?: string; brand_hint?: string | null };

/**
 * Resolves the page host to a brand slug, or explains why not. An unknown host is
 * answered 409 unknown_site with the brand the page names (nothing is stored). With
 * confirm_site {brand, official:true} the host is remembered in brand_capture_hosts
 * (a dry run checks the same rules but writes nothing) and the capture goes ahead.
 */
async function resolveSite(
  db: D1Database,
  rawHost: string,
  brandName: unknown,
  confirm: unknown,
  persist: boolean,
  now: Date,
): Promise<SiteResult> {
  const host = normaliseHost(rawHost);
  const r = await resolveCaptureBrand(db, host);
  if (r.ok) return { ok: true, slug: r.slug };
  if (r.reason === "retailer") return { ok: false, status: 400, error: `${host} is a retailer, not a brand's own site; nothing was saved` };
  const c = confirm && typeof confirm === "object" ? (confirm as ConfirmSite) : null;
  if (!c) {
    const hint = typeof brandName === "string" && brandName.trim() ? brandName.trim().slice(0, 100) : null;
    return { ok: false, status: 409, error: "unknown_site", host, brand_hint: hint };
  }
  if (c.official !== true || typeof c.brand !== "string" || !c.brand) {
    return { ok: false, status: 400, error: "confirm_site needs a brand and official: true" };
  }
  const brand = await db
    .prepare(`SELECT id, slug, name FROM brands WHERE slug = ? AND hidden_reason IS NULL AND merged_into_id IS NULL`)
    .bind(c.brand)
    .first<{ id: number; slug: string; name: string }>()
    .catch(() => null);
  if (!brand) return { ok: false, status: 422, error: `brand ${c.brand} is not a listed brand` };
  // A retailer confirmed by mistake (longislandwatch.com for Squale) would be stored as
  // the brand's own site: a host unlike the brand's name needs a second, explicit yes.
  if (!hostLooksLikeBrand(host, brand.slug, brand.name) && c.unlike_name !== true) {
    return { ok: false, status: 409, error: "confirm_unlike_name", host, brand_hint: brand.name };
  }
  if (persist) {
    try {
      await db
        .prepare(
          `INSERT INTO brand_capture_hosts (host, brand_id, confirmed_at, note)
           VALUES (?, ?, ?, 'confirmed on the capture page') ON CONFLICT(host) DO NOTHING`,
        )
        .bind(host, brand.id, now.toISOString())
        .run();
    } catch {
      return { ok: false, status: 503, error: "brand_capture_hosts is missing: apply migration 0019 first" };
    }
  }
  return { ok: true, slug: brand.slug };
}

/** Up to 10 listed brands whose name or slug contains q (prefix matches first). */
export async function searchBrands(db: D1Database, q: string): Promise<{ slug: string; name: string; website: string | null }[]> {
  const term = q.trim().toLowerCase().slice(0, 60);
  if (!term) return [];
  const like = `%${term.replace(/[\\%_]/g, "\\$&")}%`;
  const prefix = `${term.replace(/[\\%_]/g, "\\$&")}%`;
  const { results } = await db
    .prepare(
      `SELECT slug, name, website FROM brands b
        WHERE ${LISTED_BRAND} AND b.merged_into_id IS NULL
          AND (lower(name) LIKE ? ESCAPE '\\' OR slug LIKE ? ESCAPE '\\')
        ORDER BY (lower(name) LIKE ? ESCAPE '\\') DESC, name LIMIT 10`,
    )
    .bind(like, like, prefix)
    .all<{ slug: string; name: string; website: string | null }>();
  return results;
}

export interface CapturePayload {
  url: string;
  html: string;
  ref: string;
  price_text: string;
  tax_text?: string | null;
  market?: string | null;
  title?: string | null;
  /** "1" or true: add the reference if it is not in watch_references yet. */
  create?: string | number | boolean | null;
  brand?: string | null;
  name?: string | null;
  family?: string | null;
  /** Brand named by the page's JSON-LD Product; shown as a hint when the site is unknown. */
  brand_name?: string | null;
  /** The person's answer on an unknown site: this is the brand's own official site. */
  confirm_site?: ConfirmSite | null;
}

export type CaptureResult =
  | {
      ok: true;
      status: PriceStatus;
      reference: string;
      created: boolean;
      market: MarketCode;
      amount_minor: number | null;
      currency: string;
      evidence_key: string;
      run_id: number;
    }
  | { ok: false; status: number; error: string; host?: string; brand_hint?: string | null; brand?: string };

const COUNTRY_TO_MARKET: Record<string, MarketCode> = { ch: "CH", fr: "FR", gb: "UK", uk: "UK", us: "US" };

/**
 * Market from a brand URL's locale: /en-ch/… or /fr-fr/… (Rolex), /ch/en/… (Panerai).
 */
// Analytics and ad-click parameters that sites append to links. They identify the
// visitor's browser (e.g. Google's _gl carries the GA client id), say nothing about
// the price, and must not be stored with a snapshot or reference.
const TRACKING_PARAM = /^(?:_gl|_ga|_gid|_gac(?:_.*)?|utm_.*|gclid|gclsrc|dclid|gbraid|wbraid|fbclid|msclkid|yclid|twclid|ttclid|li_fat_id|mc_cid|mc_eid|_hsenc|_hsmi|mkt_tok|srsltid)$/i;

export function stripTrackingParams(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  const drop = [...u.searchParams.keys()].filter((k) => TRACKING_PARAM.test(k));
  if (drop.length === 0) return url;
  for (const k of drop) u.searchParams.delete(k);
  return u.toString();
}

export function marketFromUrl(url: string): MarketCode | null {
  let segs: string[];
  try {
    segs = new URL(url).pathname.toLowerCase().split("/").filter(Boolean);
  } catch {
    return null;
  }
  const [a, b] = segs;
  // /en-ch/ is language-country; /ch-fr/ (Grand Seiko) and /us/en/ (Movado) are
  // country-language: when the second half is a language, the first is the country.
  const lang = /^(en|fr|de|it|es|pt|nl|ja|zh|ko|ru|ar)$/;
  const lc = a?.match(/^([a-z]{2})-([a-z]{2})$/);
  if (lc) return (lang.test(lc[2]!) && COUNTRY_TO_MARKET[lc[1]!]) || COUNTRY_TO_MARKET[lc[2]!] || null;
  if (a && b && /^[a-z]{2}$/.test(a) && /^[a-z]{2}$/.test(b)) return COUNTRY_TO_MARKET[a] ?? null;
  return null;
}

const truthy = (v: unknown) => v === true || v === 1 || v === "1" || v === "true";

export async function handleCapture(
  db: D1Database,
  bucket: R2Bucket,
  p: Partial<CapturePayload>,
  now: Date = new Date(),
): Promise<CaptureResult> {
  const fail = (status: number, error: string): CaptureResult => ({ ok: false, status, error });
  if (!p || typeof p.url !== "string" || typeof p.html !== "string") return fail(400, "url and html are required");
  p.url = stripTrackingParams(p.url);
  if (typeof p.ref !== "string" || !p.ref.trim()) return fail(400, "ref (the reference code) is required");
  if (typeof p.price_text !== "string" || !p.price_text.trim()) return fail(400, "price_text is required");
  if (new TextEncoder().encode(p.html).byteLength > MAX_HTML_BYTES) return fail(413, "page copy too large");

  let host: string;
  try {
    const u = new URL(p.url);
    if (u.protocol !== "https:") return fail(400, "only https pages");
    host = u.hostname;
  } catch {
    return fail(400, "invalid url");
  }
  const site = await resolveSite(db, host, p.brand_name, p.confirm_site, true, now);
  if (!site.ok) return { ok: false, status: site.status, error: site.error, host: site.host, brand_hint: site.brand_hint };
  const brandSlug = site.slug;
  if (p.brand && p.brand !== brandSlug) return fail(400, `page is on ${host}, which is ${brandSlug}, not ${p.brand}`);

  const market = (p.market ? (p.market.toUpperCase() as MarketCode) : null) ?? marketFromUrl(p.url);
  if (!market || !(market in MARKET_CURRENCY)) return fail(400, "market not recognised; pass market=CH, FR, UK or US");
  const currency = MARKET_CURRENCY[market];

  const brand = await db
    .prepare(`SELECT id, slug FROM brands WHERE slug = ?`)
    .bind(brandSlug)
    .first<{ id: number; slug: string }>();
  if (!brand) return fail(422, `brand ${brandSlug} is not in the registry`);

  const refCode = p.ref.trim();
  let ref = await findReferenceByCode(db, brand.id, refCode);
  if (ref && ref.active === 0) return fail(409, `reference ${refCode} is left out of the tracker (inactive); nothing was saved`);
  let created = false;
  if (!ref) {
    if (!truthy(p.create)) {
      return { ...(fail(404, `reference ${refCode} is not in watch_references for ${brandSlug}; send create=1 with name to add it (brand defaults to ${brandSlug})`) as Extract<CaptureResult, { ok: false }>), brand: brandSlug };
    }
    if (!p.name?.trim()) return fail(400, "create=1 needs name");
    try {
      normaliseRefCode(refCode);
    } catch {
      return fail(400, `unusable reference code ${refCode}`);
    }
    ref = await insertWatchReference(db, {
      brand_id: brand.id,
      slug: slugifyReference(brand.slug, refCode),
      ref_code: refCode,
      name: p.name.trim(),
      family: p.family?.trim() || null,
      notes: `added by manual capture on ${now.toISOString().slice(0, 10)} from ${p.url}`,
    });
    created = true;
  }

  const parsed = parsePrice(p.price_text, currency);
  if (!parsed) return fail(422, `no price found in "${p.price_text}"`);
  if (parsed.kind === "price" && parsed.currency && parsed.currency !== currency) {
    return fail(422, `price is in ${parsed.currency} but the ${market} market uses ${currency}`);
  }
  const status: PriceStatus = parsed.kind === "price" ? "ok" : "price_on_request";
  const amountMinor = parsed.kind === "price" ? parsed.amountMinor : null;

  const source = sourceKey("brand", host);
  const runId = await startCaptureRun(db, "manual", now.toISOString());
  const header = [
    `manual capture (bookmarklet) ${now.toISOString()}`,
    `url: ${p.url}`,
    `title: ${p.title ?? ""}`,
    `reference: ${ref.slug} (seen as ${refCode})`,
    `market: ${market}`,
    `price_text: ${p.price_text}`,
    `tax_text: ${p.tax_text ?? ""}`,
  ]
    .join("\n")
    .replace(/--/g, "- -");
  const ev = await putEvidence(
    bucket,
    evidenceKey({ runId, brandSlug: brand.slug, refCode: ref.ref_code, market, source }),
    `<!--\n${header}\n-->\n${p.html}`,
    { run: String(runId), url: p.url, source, method: "manual" },
  );
  await upsertPriceSource(db, {
    brand_id: brand.id,
    market_code: market,
    source,
    method: "manual",
    tax_label: p.tax_text?.trim() || null,
    notes: "captured by hand with the bookmarklet",
  });
  await insertPriceSnapshot(db, {
    reference_id: ref.id,
    market_code: market,
    amount_minor: amountMinor,
    currency,
    status,
    captured_at: now.toISOString(),
    source_url: p.url,
    evidence_key: ev.key,
    content_hash: ev.hash,
    run_id: runId,
    source,
    method: "manual",
    tax_label: p.tax_text?.trim() || null,
  });
  await finishCaptureRun(db, runId, { [status]: 1, manual: 1 }, [], now.toISOString());
  return {
    ok: true,
    status,
    reference: ref.slug,
    created,
    market,
    amount_minor: amountMinor,
    currency,
    evidence_key: ev.key,
    run_id: runId,
  };
}

// ---------------------------------------------------------------------------
// Listing capture: one collection page, many watches (POST /api/capture/batch)
// ---------------------------------------------------------------------------

/**
 * Most rows one listing capture may carry. Rows are cheap: references and snapshots
 * go to D1 in one db.batch() each, which counts as a single query per invocation,
 * and per-row CPU is a price parse. The page copy (JSON body, R2 put) dominates and
 * does not grow with the row count. Raised from 100 to 250 on 9 Dec 2026 for
 * Girard-Perregaux's 105-watch page.
 */
export const MAX_BATCH_ROWS = 250;

export interface BatchRow {
  ref: string;
  price_text: string;
  name?: string | null;
  product_url?: string | null;
  /** "1" or true: add the reference if it is not registered (brand comes from the host). */
  create?: string | number | boolean | null;
  /** The reader saw a price converted for the visitor (currency app or shop). Refused. */
  converted?: boolean | null;
}

export interface BatchPayload {
  url: string;
  html: string;
  market?: string | null;
  title?: string | null;
  tax_text?: string | null;
  rows: BatchRow[];
  /** Check the rows and report which are new; write nothing. */
  dry_run?: string | number | boolean | null;
  brand_name?: string | null;
  confirm_site?: ConfirmSite | null;
  /** Paul's word that the brand sets these prices for the market itself (no conversion). */
  not_converted?: string | number | boolean | null;
}

export interface BatchRowResult {
  ref: string;
  ok: boolean;
  /** Reference is not registered yet (dry run) or was added (real run). */
  new?: boolean;
  status?: PriceStatus;
  reference?: string;
  amount_minor?: number | null;
  error?: string;
  /** The reference is inactive (left out of the tracker); the row is not saved. */
  left_out?: boolean;
}

export type BatchResult =
  | {
      ok: true;
      dry_run: boolean;
      market: MarketCode;
      currency: string;
      run_id: number | null;
      evidence_key: string | null;
      saved: number;
      failed: number;
      rows: BatchRowResult[];
      /** The same watches at the same prices were saved from this site in this run lately. */
      repeat_of_run?: number | null;
      /** Why every row is refused as converted ("" when none): shown to Paul on the dry run. */
      conversion?: string;
    }
  | { ok: false; status: number; error: string; host?: string; brand_hint?: string | null };

type RefRow = { id: number; slug: string; ref_code: string; brand_id: number; active?: number };

/**
 * Records one snapshot per row from a single listing page. The page copy is stored
 * once. Rows are checked one by one with the single-capture rules (price parsing,
 * currency against market, reference lookup, create=1 needs the card's name); a bad
 * row is reported and the rest are saved. D1 is touched in a few calls, not per row.
 */
export async function handleCaptureBatch(
  db: D1Database,
  bucket: R2Bucket,
  p: Partial<BatchPayload>,
  now: Date = new Date(),
): Promise<BatchResult> {
  const fail = (status: number, error: string): BatchResult => ({ ok: false, status, error });
  if (!p || typeof p.url !== "string" || typeof p.html !== "string") return fail(400, "url and html are required");
  p.url = stripTrackingParams(p.url);
  if (!Array.isArray(p.rows) || p.rows.length === 0) return fail(400, "rows is required");
  if (p.rows.length > MAX_BATCH_ROWS) return fail(413, `at most ${MAX_BATCH_ROWS} rows per listing capture`);
  if (new TextEncoder().encode(p.html).byteLength > MAX_HTML_BYTES) return fail(413, "page copy too large");

  let host: string;
  try {
    const u = new URL(p.url);
    if (u.protocol !== "https:") return fail(400, "only https pages");
    host = u.hostname;
  } catch {
    return fail(400, "invalid url");
  }
  const dry = truthy(p.dry_run);
  const site = await resolveSite(db, host, p.brand_name, p.confirm_site, !dry, now);
  if (!site.ok) return { ok: false, status: site.status, error: site.error, host: site.host, brand_hint: site.brand_hint };
  const brandSlug = site.slug;
  const market = (p.market ? (p.market.toUpperCase() as MarketCode) : null) ?? marketFromUrl(p.url);
  if (!market || !(market in MARKET_CURRENCY)) return fail(400, "market not recognised; pass market=CH, FR, UK or US");
  const currency = MARKET_CURRENCY[market];

  const brand = await db
    .prepare(`SELECT id, slug FROM brands WHERE slug = ?`)
    .bind(brandSlug)
    .first<{ id: number; slug: string }>();
  if (!brand) return fail(422, `brand ${brandSlug} is not in the registry`);

  const byVariant = new Map<string, RefRow[]>();
  const loadRefs = async () => {
    byVariant.clear();
    const { results } = await db
      .prepare(`SELECT id, slug, ref_code, brand_id, active FROM watch_references WHERE brand_id = ?`)
      .bind(brand.id)
      .all<RefRow>();
    for (const r of results)
      for (const v of refCodeVariants(r.ref_code)) {
        const l = byVariant.get(v);
        if (l) l.push(r);
        else byVariant.set(v, [r]);
      }
  };
  await loadRefs();
  // A four-digit ending is often the strap or bracelet (Hanhart 712.200-6428 and
  // 712.200-9228): two different endings are two watches, never one reference.
  const ending = (code: string) => /-(\d{4})$/.exec(refCodeVariants(code)[0] ?? "")?.[1] ?? null;
  const lookup = (code: string): RefRow | null => {
    const mine = ending(code);
    for (const v of refCodeVariants(code)) {
      for (const hit of byVariant.get(v) ?? []) {
        const theirs = ending(hit.ref_code);
        if (mine && theirs && mine !== theirs) continue;
        return hit;
      }
    }
    return null;
  };
  const conversion = truthy(p.not_converted)
    ? ""
    : pageConversion(p.html) ||
      marketConflict(p.url, market, !!p.market);

  const out: BatchRowResult[] = [];
  type Good = { out: BatchRowResult; code: string; row: BatchRow; status: PriceStatus; amountMinor: number | null; existing: RefRow | null };
  const good: Good[] = [];
  const seenCodes = new Set<string>();
  const seenRefs = new Set<number>();
  for (const row of p.rows) {
    const code = typeof row?.ref === "string" ? row.ref.trim() : "";
    const res: BatchRowResult = { ref: code, ok: false };
    out.push(res);
    if (!code) { res.error = "ref is required"; continue; }
    if (typeof row.price_text !== "string" || !row.price_text.trim()) { res.error = "price_text is required"; continue; }
    const dupKey = refCodeVariants(code)[0] ?? code;
    if (seenCodes.has(dupKey)) { res.error = "listed twice on the page; only the first is kept"; continue; }
    seenCodes.add(dupKey);
    if (conversion) { res.error = `converted price, not a list price: ${conversion}`; continue; }
    if (row.converted === true && !truthy(p.not_converted)) { res.error = "converted by a currency app, not a list price"; continue; }
    const parsed = parsePrice(row.price_text, currency);
    if (!parsed) { res.error = `no price found in "${row.price_text}"`; continue; }
    if (parsed.kind === "price" && parsed.currency && parsed.currency !== currency) {
      res.error = `price is in ${parsed.currency} but the ${market} market uses ${currency}`;
      continue;
    }
    const existing = lookup(code);
    if (existing && seenRefs.has(existing.id)) { res.error = `listed twice on the page (same reference as ${existing.ref_code}); only the first is kept`; continue; }
    if (existing) seenRefs.add(existing.id);
    if (existing && existing.active === 0) {
      res.error = "left out of the tracker (inactive reference)";
      res.left_out = true;
      continue;
    }
    if (!existing) {
      if (!dry && !truthy(row.create)) { res.error = `reference ${code} is not registered; send create=1 with the name to add it`; continue; }
      if (!row.name?.trim()) { res.error = "create=1 needs the name"; continue; }
      try { normaliseRefCode(code); } catch { res.error = `unusable reference code ${code}`; continue; }
      res.new = true;
    }
    res.ok = true;
    res.status = parsed.kind === "price" ? "ok" : "price_on_request";
    res.amount_minor = parsed.kind === "price" ? parsed.amountMinor : null;
    good.push({ out: res, code, row, status: res.status, amountMinor: res.amount_minor, existing });
  }

  const source = sourceKey("brand", host);
  // Same watches, same prices, same site and market within three days: usually a
  // second page that did not load (Yema ?page=2 gave page 1 again).
  let repeatOf: number | null = null;
  const known = good.filter((g) => g.existing && g.amountMinor != null);
  if (known.length >= 5) {
    const since = new Date(now.getTime() - 3 * 86400_000).toISOString();
    type Prev = { run_id: number; reference_id: number; amount_minor: number | null };
    const { results } = await db
      .prepare(
        `SELECT run_id, reference_id, amount_minor FROM price_snapshots
          WHERE source = ? AND market_code = ? AND captured_at >= ? AND run_id IS NOT NULL`,
      )
      .bind(source, market, since)
      .all<Prev>()
      .catch(() => ({ results: [] as Prev[] }));
    const want = new Set(known.map((g) => `${g.existing!.id}:${g.amountMinor}`));
    const per = new Map<number, number>();
    for (const r of results) if (want.has(`${r.reference_id}:${r.amount_minor}`)) per.set(r.run_id, (per.get(r.run_id) ?? 0) + 1);
    for (const [run, n] of per) if (n >= known.length * 0.9 && (repeatOf == null || run > repeatOf)) repeatOf = run;
  }

  const summary = (runId: number | null, key: string | null): BatchResult => ({
    ok: true,
    dry_run: dry,
    market,
    currency,
    run_id: runId,
    evidence_key: key,
    saved: dry ? 0 : good.filter((g) => g.out.ok).length,
    failed: out.filter((r) => !r.ok).length,
    rows: out,
    repeat_of_run: repeatOf,
    conversion,
  });
  if (dry || good.length === 0) return summary(null, null);

  // Add the missing references in one batch, then read their ids back.
  const missing = good.filter((g) => !g.existing);
  if (missing.length > 0) {
    const note = `added by manual listing capture on ${now.toISOString().slice(0, 10)} from ${p.url}`;
    await db.batch(
      missing.map((g) =>
        db
          .prepare(
            `INSERT INTO watch_references (brand_id, slug, ref_code, name, family, notes)
             VALUES (?, ?, ?, ?, NULL, ?) ON CONFLICT(brand_id, ref_code) DO NOTHING`,
          )
          .bind(brand.id, slugifyReference(brand.slug, g.code), g.code, g.row.name!.trim(), note),
      ),
    );
    await loadRefs();
    for (const g of missing) g.existing = lookup(g.code);
  }

  const runId = await startCaptureRun(db, "manual", now.toISOString());
  const rowLines = good.map((g) => `${g.code}\t${g.row.price_text.trim()}\t${g.row.product_url ?? ""}`).join("\n");
  const header = [
    `manual listing capture (bookmarklet) ${now.toISOString()}`,
    `url: ${p.url}`,
    `title: ${p.title ?? ""}`,
    `market: ${market}`,
    `tax_text: ${p.tax_text ?? ""}`,
    `rows (reference, price_text, product_url):`,
    rowLines,
  ]
    .join("\n")
    .replace(/--/g, "- -");
  const ev = await putEvidence(
    bucket,
    evidenceKey({ runId, brandSlug: brand.slug, refCode: "listing", market, source }),
    `<!--\n${header}\n-->\n${p.html}`,
    { run: String(runId), url: p.url, source, method: "manual" },
  );
  await upsertPriceSource(db, {
    brand_id: brand.id,
    market_code: market,
    source,
    method: "manual",
    tax_label: p.tax_text?.trim() || null,
    notes: "captured by hand with the bookmarklet",
  });
  const taxLabel = p.tax_text?.trim() || null;
  const snaps: NewPriceSnapshot[] = [];
  for (const g of good) {
    if (!g.existing) {
      g.out.ok = false;
      g.out.error = "reference could not be added";
      continue;
    }
    g.out.reference = g.existing.slug;
    snaps.push({
      reference_id: g.existing.id,
      market_code: market,
      amount_minor: g.amountMinor,
      currency,
      status: g.status,
      captured_at: now.toISOString(),
      source_url: p.url,
      evidence_key: ev.key,
      content_hash: ev.hash,
      run_id: runId,
      source,
      method: "manual",
      tax_label: taxLabel,
    });
  }
  await insertPriceSnapshots(db, snaps);
  const counts: Record<string, number> = { manual: snaps.length };
  for (const s of snaps) counts[s.status] = (counts[s.status] ?? 0) + 1;
  await finishCaptureRun(db, runId, counts, out.filter((r) => !r.ok).map((r) => ({ ref: r.ref, error: r.error })), now.toISOString());
  return summary(runId, ev.key);
}
