/**
 * Reader-reported prices: validation, storage and the moderation queries.
 *
 * Nothing here touches price_snapshots. A reader price is public only when it is
 * `approved` AND matched to a reference (reference_id set); it is shown in its own
 * "Reported by readers" section and nowhere else.
 */
import { parsePrice } from "@baromontres/shared/parse-price";
import { deletePhoto, type PhotoType } from "./photo.ts";
import { flagCountSql } from "./spam.ts";

export const CURRENCIES = ["CHF", "EUR", "GBP", "USD"] as const;
export const MARKETS = ["CH", "FR", "UK", "US"] as const;
export type Currency = (typeof CURRENCIES)[number];
export type Market = (typeof MARKETS)[number];
export type PriceStatus = "pending" | "approved" | "rejected" | "withdrawn";

export const MAX_AMOUNT_MAJOR = 10_000_000;
export const MAX_URL = 500;
export const MAX_SOURCE_TEXT = 300;
export const MAX_FIELD = 100;
export const MAX_AGE_YEARS = 2;
export const MAX_REASON = 300;

/** What the reader typed, kept verbatim for re-rendering the form. */
export interface PriceFormValues {
  brand: string;
  reference: string;
  model: string;
  amount: string;
  currency: string;
  market: string;
  source_url: string;
  source_text: string;
  seen_on: string;
}

export const emptyValues = (): PriceFormValues => ({
  brand: "", reference: "", model: "", amount: "", currency: "CHF", market: "", source_url: "", source_text: "", seen_on: "",
});

export function readPriceForm(form: URLSearchParams): PriceFormValues {
  const get = (k: string) => (form.get(k) ?? "").replace(/\s+/g, " ").trim();
  return {
    brand: get("brand"), reference: get("reference"), model: get("model"), amount: get("amount"),
    currency: get("currency").toUpperCase(), market: get("market").toUpperCase(),
    source_url: (form.get("source_url") ?? "").trim(), source_text: get("source_text"), seen_on: get("seen_on"),
  };
}

export interface CleanPrice {
  brand_text: string;
  reference_text: string;
  model_text: string;
  amount_minor: number;
  currency: Currency;
  market: Market | null;
  source_url: string | null;
  source_text: string | null;
  seen_on: string;
}

/** An https URL with a real host name: no credentials, no IP address, no localhost or internal names. */
export function cleanSourceUrl(raw: string): string | null {
  if (!raw || raw.length > MAX_URL || /[\s<>"'`]/.test(raw)) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null; // also rejects [IPv6] and bare names
  if (/^[\d.]+$/.test(host) || /^0x[0-9a-f]+$/i.test(host.split(".")[0] ?? "")) return null; // IPv4 in any spelling
  const tld = host.slice(host.lastIndexOf(".") + 1);
  if (/^\d+$/.test(tld)) return null;
  if (["localhost", "local", "internal", "lan", "home", "corp", "test", "invalid", "example"].includes(tld)) return null;
  return u.href;
}

export const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const isoDay = (d: Date): string => d.toISOString().slice(0, 10);

export function cleanSeenOn(raw: string, now: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const d = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || isoDay(d) !== raw) return null;
  const today = new Date(now);
  const oldest = new Date(today);
  oldest.setUTCFullYear(oldest.getUTCFullYear() - MAX_AGE_YEARS);
  return raw > isoDay(today) || raw < isoDay(oldest) ? null : raw;
}

/** Validates the form. Never touches the database. */
export function validatePrice(v: PriceFormValues, now: number): { ok: true; clean: CleanPrice } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const need = (label: string, s: string) => {
    if (!s) errors.push(`Please enter the ${label}.`);
    else if ([...s].length > MAX_FIELD) errors.push(`Please keep the ${label} under ${MAX_FIELD} characters.`);
  };
  need("brand", v.brand);
  need("reference", v.reference);
  need("model", v.model);

  let amount_minor = 0;
  const currency = (CURRENCIES as readonly string[]).includes(v.currency) ? (v.currency as Currency) : null;
  if (!currency) errors.push("Please choose a currency: CHF, EUR, GBP or USD.");
  const parsed = v.amount && v.amount.length <= 40 ? parsePrice(v.amount, currency ?? undefined) : null;
  if (!parsed || parsed.kind !== "price") errors.push("Please enter the price as a number, for example 9,900.");
  else if (currency && parsed.currency && parsed.currency !== currency)
    errors.push(`The amount names ${parsed.currency} but you chose ${currency}. Please make them agree.`);
  else if (parsed.amountMinor < 100 || parsed.amountMinor > MAX_AMOUNT_MAJOR * 100)
    errors.push(`The price must be between 1 and ${MAX_AMOUNT_MAJOR.toLocaleString("en-GB")}.`);
  else amount_minor = parsed.amountMinor;

  if (v.market && !(MARKETS as readonly string[]).includes(v.market)) errors.push("Please choose a market from the list, or leave it empty.");

  let source_url: string | null = null;
  if (v.source_url) {
    source_url = cleanSourceUrl(v.source_url);
    if (!source_url) errors.push(`The source link must be a public https address (up to ${MAX_URL} characters), not an IP address or a local name.`);
  }
  if ([...v.source_text].length > MAX_SOURCE_TEXT) errors.push(`Please keep the source description under ${MAX_SOURCE_TEXT} characters.`);
  if (!v.source_url && !v.source_text) errors.push("Please give a source: a link, a description of where you saw the price, or both.");

  const seen_on = cleanSeenOn(v.seen_on, now);
  if (!seen_on) errors.push(`Please give the date you saw the price (YYYY-MM-DD): not in the future and no more than ${MAX_AGE_YEARS} years ago.`);

  if (errors.length || !currency || !seen_on) return { ok: false, errors };
  return {
    ok: true,
    clean: {
      brand_text: v.brand, reference_text: v.reference, model_text: v.model, amount_minor, currency,
      market: (v.market as Market) || null, source_url, source_text: v.source_text || null, seen_on,
    },
  };
}

const norm = (s: string): string => s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Registry brand for the typed name (name, slug or alias), or null. */
export async function matchBrand(db: D1Database, text: string): Promise<number | null> {
  const key = norm(text);
  if (!key) return null;
  const { results } = await db.prepare(`SELECT id, name, slug FROM brands WHERE hidden_reason IS NULL`).all<{ id: number; name: string; slug: string }>();
  const hit = results.find((b) => norm(b.name) === key || norm(b.slug) === key);
  if (hit) return hit.id;
  const aliases = await db.prepare(`SELECT brand_id, alias FROM brand_aliases`).all<{ brand_id: number; alias: string }>();
  return aliases.results.find((a) => norm(a.alias) === key)?.brand_id ?? null;
}

/** Tracked reference of this brand whose code matches the typed text after normalisation. */
export async function matchReference(db: D1Database, brandId: number, text: string): Promise<number | null> {
  const key = norm(text);
  if (!key) return null;
  const { results } = await db
    .prepare(`SELECT id, ref_code FROM watch_references WHERE brand_id = ? AND active = 1`)
    .bind(brandId)
    .all<{ id: number; ref_code: string }>();
  return results.find((r) => norm(r.ref_code) === key)?.id ?? null;
}

export async function insertPrice(db: D1Database, userId: number, c: CleanPrice, ipHash: string, photo?: { key: string; type: PhotoType }, spamFlags: string | null = null): Promise<number> {
  const brandId = await matchBrand(db, c.brand_text);
  const referenceId = brandId ? await matchReference(db, brandId, c.reference_text) : null;
  const r = await db
    .prepare(
      `INSERT INTO user_prices (user_id, brand_id, brand_text, reference_id, reference_text, model_text, amount_minor, currency, market, source_url, source_text, seen_on, ip_hash, photo_key, photo_type, spam_flags)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(userId, brandId, c.brand_text, referenceId, c.reference_text, c.model_text, c.amount_minor, c.currency, c.market, c.source_url, c.source_text, c.seen_on, ipHash, photo?.key ?? null, photo?.type ?? null, spamFlags)
    .first<{ id: number }>();
  return r!.id;
}

// ── Public display ────────────────────────────────────────────────────────

export interface ReaderPrice {
  id: number;
  seen_on: string;
  amount_minor: number;
  currency: string;
  market: string | null;
  source_url: string | null;
  source_text: string | null;
  name: string | null;
  /** `p/<id>` when an approved photo is attached; shown as a thumbnail link. */
  photo_key: string | null;
}

/** Approved prices for one reference, newest first. The display name is NULL for anonymised rows. */
export async function listApprovedForReference(db: D1Database, referenceId: number): Promise<ReaderPrice[]> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.seen_on, p.amount_minor, p.currency, p.market, p.source_url, p.source_text, p.photo_key,
              CASE WHEN u.status = 'deleted' THEN NULL ELSE u.display_name END AS name
         FROM user_prices p LEFT JOIN users u ON u.id = p.user_id
        WHERE p.reference_id = ? AND p.status = 'approved'
        ORDER BY p.seen_on DESC, p.id DESC LIMIT 50`,
    )
    .bind(referenceId)
    .all<ReaderPrice>();
  return results;
}

// ── The reader's own submissions ──────────────────────────────────────────

export interface MyPrice {
  id: number;
  created_at: string;
  brand_text: string | null;
  reference_text: string | null;
  model_text: string | null;
  amount_minor: number;
  currency: string;
  seen_on: string;
  status: PriceStatus;
  reject_reason: string | null;
}

export async function listMine(db: D1Database, userId: number): Promise<MyPrice[]> {
  const { results } = await db
    .prepare(
      `SELECT id, created_at, brand_text, reference_text, model_text, amount_minor, currency, seen_on, status, reject_reason
         FROM user_prices WHERE user_id = ? ORDER BY id DESC LIMIT 100`,
    )
    .bind(userId)
    .all<MyPrice>();
  return results;
}

/** Withdraw while pending; the photo, if any, is deleted. Returns false when it is not theirs or no longer pending. */
export async function withdrawPrice(db: D1Database, userId: number, id: number, bucket?: R2Bucket): Promise<boolean> {
  const r = await db
    .prepare(`UPDATE user_prices SET status = 'withdrawn' WHERE id = ? AND user_id = ? AND status = 'pending' RETURNING photo_key`)
    .bind(id, userId)
    .first<{ photo_key: string | null }>();
  if (!r) return false;
  await dropPhoto(db, id, r.photo_key, bucket);
  return true;
}

/** Delete the object, then forget the key. If the delete fails the key stays, so a later sweep can retry. */
export async function dropPhoto(db: D1Database, id: number, key: string | null, bucket?: R2Bucket): Promise<void> {
  if (!key) return;
  if (await deletePhoto(bucket, key)) await db.prepare(`UPDATE user_prices SET photo_key = NULL, photo_type = NULL WHERE id = ?`).bind(id).run();
}

// ── Moderation ────────────────────────────────────────────────────────────

export interface AdminPrice extends MyPrice {
  user_id: number | null;
  user_name: string | null;
  brand_id: number | null;
  reference_id: number | null;
  brand_name: string | null;
  ref_code: string | null;
  ref_slug: string | null;
  market: string | null;
  source_url: string | null;
  source_text: string | null;
  moderated_by: string | null;
  moderated_at: string | null;
  photo_key: string | null;
  photo_type: string | null;
  spam_flags: string | null;
  ai_score: number | null;
  ai_label: string | null;
}

const ADMIN_SELECT = `SELECT p.id, p.created_at, p.brand_text, p.reference_text, p.model_text, p.amount_minor, p.currency, p.seen_on, p.status,
         p.reject_reason, p.user_id, u.display_name AS user_name, p.brand_id, p.reference_id, b.name AS brand_name,
         r.ref_code, r.slug AS ref_slug, p.market, p.source_url, p.source_text, p.moderated_by, p.moderated_at, p.photo_key, p.photo_type, p.spam_flags, p.ai_score, p.ai_label
    FROM user_prices p
    LEFT JOIN users u ON u.id = p.user_id
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN watch_references r ON r.id = p.reference_id`;

export const ADMIN_PAGE_SIZE = 50;
export type AdminFilter = PriceStatus | "all";

export async function countByStatus(db: D1Database): Promise<Record<PriceStatus, number>> {
  const { results } = await db.prepare(`SELECT status, COUNT(*) AS n FROM user_prices GROUP BY status`).all<{ status: PriceStatus; n: number }>();
  const out = { pending: 0, approved: 0, rejected: 0, withdrawn: 0 };
  for (const r of results) out[r.status] = r.n;
  return out;
}

export async function listAdmin(db: D1Database, status: AdminFilter, page: number): Promise<{ rows: AdminPrice[]; total: number }> {
  const where = status === "all" ? "" : "WHERE p.status = ?";
  const args = status === "all" ? [] : [status];
  const total = (await db.prepare(`SELECT COUNT(*) AS n FROM user_prices p ${where}`).bind(...args).first<{ n: number }>())?.n ?? 0;
  const { results } = await db
    .prepare(`${ADMIN_SELECT} ${where} ORDER BY ${status === "pending" ? `${flagCountSql("p.spam_flags")} DESC, coalesce(p.ai_score, -1) DESC, p.id ASC` : "p.id DESC"} LIMIT ? OFFSET ?`)
    .bind(...args, ADMIN_PAGE_SIZE, (page - 1) * ADMIN_PAGE_SIZE)
    .all<AdminPrice>();
  return { rows: results, total };
}

export const getAdminPrice = (db: D1Database, id: number) => db.prepare(`${ADMIN_SELECT} WHERE p.id = ?`).bind(id).first<AdminPrice>();

/** Approve a pending price. Returns the affected reference slug (for the cache purge) or false. */
export async function approvePrice(db: D1Database, id: number, actor: string): Promise<{ slug: string | null } | false> {
  const r = await db
    .prepare(`UPDATE user_prices SET status = 'approved', reject_reason = NULL, moderated_by = ?, moderated_at = datetime('now') WHERE id = ? AND status = 'pending'`)
    .bind(actor, id)
    .run();
  if (r.meta.changes !== 1) return false;
  return { slug: await slugOf(db, id) };
}

/** Reject a pending or approved price (taking an approved one down) and delete its photo. Returns the slug to purge, or false. */
export async function rejectPrice(db: D1Database, id: number, actor: string, reason: string, bucket?: R2Bucket): Promise<{ slug: string | null } | false> {
  const r = await db
    .prepare(`UPDATE user_prices SET status = 'rejected', reject_reason = ?, moderated_by = ?, moderated_at = datetime('now') WHERE id = ? AND status IN ('pending', 'approved') RETURNING photo_key`)
    .bind(reason, actor, id)
    .first<{ photo_key: string | null }>();
  if (!r) return false;
  await dropPhoto(db, id, r.photo_key, bucket);
  return { slug: await slugOf(db, id) };
}

async function slugOf(db: D1Database, id: number): Promise<string | null> {
  return (
    (await db.prepare(`SELECT r.slug FROM user_prices p JOIN watch_references r ON r.id = p.reference_id WHERE p.id = ?`).bind(id).first<{ slug: string }>())?.slug ?? null
  );
}

/**
 * Edit-match: attach a registry brand and/or reference, by slug. A reference slug is
 * "brand/ref" and also fixes the brand. Empty fields leave things as they are; the word
 * "none" detaches. Returns the slugs to purge (old and new), or an error message.
 */
export async function matchPrice(
  db: D1Database,
  id: number,
  brandSlug: string,
  refSlug: string,
): Promise<{ ok: true; purge: string[] } | { ok: false; error: string }> {
  const cur = await db.prepare(`SELECT status, brand_id, reference_id FROM user_prices WHERE id = ?`).bind(id).first<{ status: PriceStatus; brand_id: number | null; reference_id: number | null }>();
  if (!cur) return { ok: false, error: "No such price." };
  const before = await slugOf(db, id);
  let brandId = cur.brand_id;
  let referenceId = cur.reference_id;
  if (brandSlug.toLowerCase() === "none") {
    brandId = null;
    referenceId = null;
  } else if (brandSlug) {
    const b = await db.prepare(`SELECT id FROM brands WHERE slug = ?`).bind(brandSlug.toLowerCase()).first<{ id: number }>();
    if (!b) return { ok: false, error: `No brand with slug “${brandSlug}”.` };
    if (b.id !== brandId) referenceId = null;
    brandId = b.id;
  }
  if (refSlug.toLowerCase() === "none") referenceId = null;
  else if (refSlug) {
    const r = await db.prepare(`SELECT id, brand_id FROM watch_references WHERE slug = ?`).bind(refSlug.toLowerCase()).first<{ id: number; brand_id: number }>();
    if (!r) return { ok: false, error: `No reference with slug “${refSlug}”.` };
    if (brandId !== null && brandId !== r.brand_id) return { ok: false, error: "That reference belongs to a different brand." };
    brandId = r.brand_id;
    referenceId = r.id;
  }
  await db.prepare(`UPDATE user_prices SET brand_id = ?, reference_id = ? WHERE id = ?`).bind(brandId, referenceId, id).run();
  const after = await slugOf(db, id);
  return { ok: true, purge: cur.status === "approved" ? [before, after].filter((s): s is string => !!s) : [] };
}

/** Drop the cached copy of a reference page so an approval shows at once in this datacentre. */
export async function purgeReferencePage(origin: string, slugs: (string | null)[]): Promise<void> {
  if (typeof caches === "undefined" || !("default" in caches)) return;
  const cache = (caches as unknown as { default: Cache }).default;
  for (const s of slugs) if (s) await cache.delete(new Request(`${origin}/prices/${s}`, { method: "GET" })).catch(() => {});
}
