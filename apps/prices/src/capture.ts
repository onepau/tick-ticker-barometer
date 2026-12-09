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
  | { ok: false; status: number; error: string };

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
  const lc = a?.match(/^[a-z]{2}-([a-z]{2})$/);
  if (lc) return COUNTRY_TO_MARKET[lc[1]!] ?? null;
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
  const brandSlug = MANUAL_HOSTS[host];
  if (!brandSlug) return fail(400, `manual capture is set up for ${Object.keys(MANUAL_HOSTS).join(", ")} only`);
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
      return fail(404, `reference ${refCode} is not in watch_references for ${brandSlug}; send create=1 with brand and name to add it`);
    }
    if (!p.brand || !p.name?.trim()) return fail(400, "create=1 needs brand and name");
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
    }
  | { ok: false; status: number; error: string };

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
  const brandSlug = MANUAL_HOSTS[host];
  if (!brandSlug) return fail(400, `manual capture is set up for ${Object.keys(MANUAL_HOSTS).join(", ")} only`);
  const market = (p.market ? (p.market.toUpperCase() as MarketCode) : null) ?? marketFromUrl(p.url);
  if (!market || !(market in MARKET_CURRENCY)) return fail(400, "market not recognised; pass market=CH, FR, UK or US");
  const currency = MARKET_CURRENCY[market];
  const dry = truthy(p.dry_run);

  const brand = await db
    .prepare(`SELECT id, slug FROM brands WHERE slug = ?`)
    .bind(brandSlug)
    .first<{ id: number; slug: string }>();
  if (!brand) return fail(422, `brand ${brandSlug} is not in the registry`);

  const byVariant = new Map<string, RefRow>();
  const loadRefs = async () => {
    const { results } = await db
      .prepare(`SELECT id, slug, ref_code, brand_id, active FROM watch_references WHERE brand_id = ?`)
      .bind(brand.id)
      .all<RefRow>();
    for (const r of results) for (const v of refCodeVariants(r.ref_code)) byVariant.set(v, r);
  };
  await loadRefs();
  const lookup = (code: string): RefRow | null => {
    for (const v of refCodeVariants(code)) {
      const hit = byVariant.get(v);
      if (hit) return hit;
    }
    return null;
  };

  const out: BatchRowResult[] = [];
  type Good = { out: BatchRowResult; code: string; row: BatchRow; status: PriceStatus; amountMinor: number | null; existing: RefRow | null };
  const good: Good[] = [];
  const seenCodes = new Set<string>();
  for (const row of p.rows) {
    const code = typeof row?.ref === "string" ? row.ref.trim() : "";
    const res: BatchRowResult = { ref: code, ok: false };
    out.push(res);
    if (!code) { res.error = "ref is required"; continue; }
    if (typeof row.price_text !== "string" || !row.price_text.trim()) { res.error = "price_text is required"; continue; }
    const dupKey = refCodeVariants(code)[0] ?? code;
    if (seenCodes.has(dupKey)) { res.error = "listed twice on the page; only the first is kept"; continue; }
    seenCodes.add(dupKey);
    const parsed = parsePrice(row.price_text, currency);
    if (!parsed) { res.error = `no price found in "${row.price_text}"`; continue; }
    if (parsed.kind === "price" && parsed.currency && parsed.currency !== currency) {
      res.error = `price is in ${parsed.currency} but the ${market} market uses ${currency}`;
      continue;
    }
    const existing = lookup(code);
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

  const source = sourceKey("brand", host);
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
