/** The database side of spam screening: settings, duplicate lookups and the flags for one new or edited item. */
import { DEFAULT_CONFIG, SPAM_KEYS, parseConfig, serializeFlags, spamFlags, sqlTimeMs, type SpamConfig } from "./spam.ts";
import type { CleanPrice } from "./prices.ts";

/** Settings from site_text; any failure (missing table, no D1) gives the built-in defaults. */
export async function loadSpamConfig(db: D1Database): Promise<SpamConfig> {
  try {
    const { results } = await db
      .prepare(`SELECT key, body FROM site_text WHERE key IN (${SPAM_KEYS.map(() => "?").join(",")})`)
      .bind(...SPAM_KEYS)
      .all<{ key: string; body: string }>();
    return parseConfig(Object.fromEntries(results.map((r) => [r.key, r.body])));
  } catch {
    return DEFAULT_CONFIG;
  }
}

/** Age of the account in ms (a missing or unreadable date counts as new). */
export const accountAgeMs = (createdAt: string | null | undefined, now: number): number => {
  const t = createdAt ? sqlTimeMs(createdAt) : NaN;
  return Number.isFinite(t) ? Math.max(0, now - t) : 0;
};

/** The same comment text from this user in the last 24 hours (own comment `exceptId` ignored). */
export async function duplicateComment(db: D1Database, userId: number, body: string, exceptId = 0): Promise<boolean> {
  const r = await db
    .prepare(`SELECT 1 AS x FROM comments WHERE user_id = ? AND id <> ? AND status <> 'deleted' AND created_at > datetime('now', '-1 day') AND lower(body) = lower(?) LIMIT 1`)
    .bind(userId, exceptId, body)
    .first();
  return !!r;
}

/** The same price report (watch, amount, currency, source) from this user in the last 24 hours. */
export async function duplicatePrice(db: D1Database, userId: number, c: CleanPrice): Promise<boolean> {
  const r = await db
    .prepare(
      `SELECT 1 AS x FROM user_prices WHERE user_id = ? AND created_at > datetime('now', '-1 day')
          AND lower(brand_text) = lower(?) AND lower(reference_text) = lower(?) AND amount_minor = ? AND currency = ?
          AND coalesce(source_text, '') = ? AND coalesce(source_url, '') = ? LIMIT 1`,
    )
    .bind(userId, c.brand_text, c.reference_text, c.amount_minor, c.currency, c.source_text ?? "", c.source_url ?? "")
    .first();
  return !!r;
}

/** The text of a price that is worth screening: what the reader wrote freely. */
export const priceText = (c: Pick<CleanPrice, "source_text" | "model_text">): string => [c.source_text, c.model_text].filter(Boolean).join("\n");

/** Stored flags for a new comment or an edit. Never throws: a failure here must not stop a comment being saved. */
export async function commentFlags(db: D1Database, user: { id: number; created_at: string }, body: string, now: number, exceptId = 0): Promise<string | null> {
  try {
    const [cfg, duplicate] = await Promise.all([loadSpamConfig(db), duplicateComment(db, user.id, body, exceptId)]);
    return serializeFlags(spamFlags({ text: body, accountAgeMs: accountAgeMs(user.created_at, now), duplicate }, cfg));
  } catch {
    return null;
  }
}

export async function priceFlags(db: D1Database, user: { id: number; created_at: string }, c: CleanPrice, now: number): Promise<string | null> {
  try {
    const [cfg, duplicate] = await Promise.all([loadSpamConfig(db), duplicatePrice(db, user.id, c)]);
    return serializeFlags(spamFlags({ text: priceText(c), urls: c.source_url ? [c.source_url] : [], accountAgeMs: accountAgeMs(user.created_at, now), duplicate }, cfg));
  } catch {
    return null;
  }
}
