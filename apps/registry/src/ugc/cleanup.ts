/**
 * The daily clean-up (cron) and the admin's "Run clean-up now". Retention: 90 days for
 * rejected, withdrawn and deleted content and for IP hashes; expired tokens and sessions
 * go as soon as they expire (a day's grace for tokens); unconfirmed accounts after 7 days.
 *
 * Free-plan budget: about a dozen D1 statements and one R2 batch delete per run (R2's
 * delete takes up to 1,000 keys in a single call), far below 50 subrequests. Each DELETE is
 * capped at BATCH rows so a large backlog is worked off over several days rather than in one
 * 10 ms CPU slice; every step is idempotent and the result says whether more remains.
 */
import { IP_HASH_RETENTION_DAYS, purgeExpired } from "../auth/service.ts";

export const RETENTION_DAYS = 90;
export const BATCH = 500;
export const PHOTO_BATCH = 200;

export interface CleanupResult {
  prices: number;
  comments: number;
  reports: number;
  photos: number;
  ipHashes: number;
  tokens: number;
  sessions: number;
  mailLog: number;
  unconfirmedUsers: number;
  aiUsage: number;
  /** True when a capped step stopped at its limit: run again (the next daily run will). */
  more: boolean;
}

const ago = `-${RETENTION_DAYS} days`;
const changes = (r: { meta: { changes?: number } }): number => Number(r.meta.changes ?? 0);

export async function runCleanup(env: { DB: D1Database; UGC?: R2Bucket }, now = Date.now()): Promise<CleanupResult> {
  const db = env.DB;
  const t = Math.floor(now / 1000);
  const out: CleanupResult = { prices: 0, comments: 0, reports: 0, photos: 0, ipHashes: 0, tokens: 0, sessions: 0, mailLog: 0, unconfirmedUsers: 0, aiUsage: 0, more: false };
  const run = async (sql: string, ...args: unknown[]) => changes(await db.prepare(sql).bind(...args).run());

  // Auth tables first, counted here; then purgeExpired (the routine every sign-in request runs) for
  // unconfirmed accounts and its own shorter windows.
  out.tokens = await run(`DELETE FROM login_tokens WHERE expires_at < ?`, t - 86_400);
  out.sessions = await run(`DELETE FROM sessions WHERE expires_at < ?`, t);
  out.mailLog = await run(`DELETE FROM mail_log WHERE created_at < ?`, t - RETENTION_DAYS * 86_400);
  const usersBefore = (await db.prepare(`SELECT COUNT(*) AS n FROM users WHERE status = 'pending'`).first<{ n: number }>())?.n ?? 0;
  await purgeExpired(db, now);
  out.unconfirmedUsers = usersBefore - ((await db.prepare(`SELECT COUNT(*) AS n FROM users WHERE status = 'pending'`).first<{ n: number }>())?.n ?? 0);
  out.aiUsage = await run(`DELETE FROM ai_usage WHERE day < date('now', ?)`, ago);

  // Photos of old rejected / withdrawn prices (normally already gone; this retries failed deletes).
  const photos = (
    await db
      .prepare(
        `SELECT id, photo_key FROM user_prices WHERE photo_key IS NOT NULL AND status IN ('rejected', 'withdrawn')
            AND coalesce(moderated_at, created_at) < datetime('now', ?) LIMIT ?`,
      )
      .bind(ago, PHOTO_BATCH)
      .all<{ id: number; photo_key: string }>()
  ).results;
  if (photos.length === PHOTO_BATCH) out.more = true;
  if (photos.length && env.UGC) {
    try {
      await env.UGC.delete(photos.map((p) => p.photo_key));
      for (const p of photos) await db.prepare(`UPDATE user_prices SET photo_key = NULL, photo_type = NULL WHERE id = ?`).bind(p.id).run();
      out.photos = photos.length;
    } catch (e) {
      // Keep the keys so tomorrow's run retries; the rows stay too (they are cleared below only without a photo).
      console.error("cleanup photo delete failed", e instanceof Error ? e.message : "error");
    }
  }

  // Rejected or withdrawn prices (photo already gone) and rejected or deleted comments, with their reports.
  out.prices = await run(
    `DELETE FROM user_prices WHERE id IN (SELECT id FROM user_prices WHERE status IN ('rejected', 'withdrawn') AND photo_key IS NULL
        AND coalesce(moderated_at, created_at) < datetime('now', ?) LIMIT ?)`,
    ago, BATCH,
  );
  const goneComments = `SELECT id FROM comments WHERE status IN ('rejected', 'deleted') AND coalesce(moderated_at, created_at) < datetime('now', ?1) LIMIT ?2`;
  out.reports = await run(`DELETE FROM comment_reports WHERE comment_id IN (${goneComments})`, ago, BATCH);
  out.comments = await run(`DELETE FROM comments WHERE id IN (${goneComments})`, ago, BATCH);
  if (out.prices === BATCH || out.comments === BATCH) out.more = true;

  // IP hashes older than 90 days (sign-up, prices, comments). Approved content keeps everything else.
  out.ipHashes =
    (await run(`UPDATE user_prices SET ip_hash = NULL WHERE id IN (SELECT id FROM user_prices WHERE ip_hash IS NOT NULL AND created_at < datetime('now', ?) LIMIT ?)`, ago, BATCH)) +
    (await run(`UPDATE comments SET ip_hash = NULL WHERE id IN (SELECT id FROM comments WHERE ip_hash IS NOT NULL AND created_at < datetime('now', ?) LIMIT ?)`, ago, BATCH)) +
    (await run(`UPDATE users SET ip_hash = NULL WHERE id IN (SELECT id FROM users WHERE ip_hash IS NOT NULL AND created_at < datetime('now', ?) LIMIT ?)`, `-${IP_HASH_RETENTION_DAYS} days`, BATCH));
  if (out.ipHashes >= BATCH) out.more = true;
  return out;
}

export const summarise = (r: CleanupResult): string =>
  Object.entries(r)
    .filter(([k]) => k !== "more")
    .map(([k, v]) => `${k}=${v}`)
    .join(" ") + (r.more ? " more=1" : "");
