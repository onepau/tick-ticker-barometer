/**
 * Registration, sign-in links and token use. Database logic only: no request or response
 * objects, and the clock is passed in, so every rule here is unit-testable.
 *
 * Enumeration resistance: whether or not an address is registered, requestRegistration and
 * requestSignIn return the same outcome kinds in the same order of checks, and the limits
 * count every request (sent or not). The caller shows one generic page for "accepted".
 */
import { randomToken, sha256Hex } from "./crypto.ts";
import type { MailMessage } from "../mail/index.ts";
import { confirmRegistrationEmail, signInEmail } from "../mail/templates.ts";

export const TERMS_VERSION = "2026-12-draft";
export const TOKEN_TTL_S = 15 * 60;
export const PENDING_PURGE_DAYS = 7;
export const IP_HASH_RETENTION_DAYS = 90;

export const LIMITS = {
  perEmail15m: 3,
  perEmailDay: 6,
  perIpHour: 10,
  globalDay: 80,
} as const;

export interface RequestContext {
  db: D1Database;
  /** Secret-derived salt for address and IP hashes. */
  salt: string;
  origin: string;
  ip: string;
  now: number;
}

export type RequestOutcome =
  /** Show the generic "if that address can be used" page; `mail` is set when one must be sent. */
  | { kind: "accepted"; mail?: MailMessage }
  | { kind: "ip_limited" }
  | { kind: "mail_capped" }
  | { kind: "name_taken" };

const nowS = (ms: number): number => Math.floor(ms / 1000);

export const hashEmail = (email: string, salt: string): Promise<string> => sha256Hex(`${email.toLowerCase()}:${salt}`);
export const hashIp = (ip: string, salt: string): Promise<string> => sha256Hex(`${ip}:${salt}`);

interface UserRow {
  id: number;
  status: string;
}

async function count(db: D1Database, sql: string, ...binds: unknown[]): Promise<number> {
  return (await db.prepare(sql).bind(...binds).first<{ n: number }>())?.n ?? 0;
}

async function issueToken(db: D1Database, userId: number, purpose: "register" | "login", ipHash: string, now: number): Promise<string> {
  const token = randomToken();
  const t = nowS(now);
  await db
    .prepare(`INSERT INTO login_tokens (token_hash, user_id, purpose, created_at, expires_at, ip_hash) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(await sha256Hex(token), userId, purpose, t, t + TOKEN_TTL_S, ipHash)
    .run();
  return token;
}

const linkFor = (origin: string, token: string): string => `${origin}/auth/verify?token=${token}`;

/** Housekeeping on every request: cheap deletes keyed on indexed columns. */
export async function purgeExpired(db: D1Database, now: number): Promise<void> {
  const t = nowS(now);
  await db.prepare(`DELETE FROM users WHERE status = 'pending' AND created_at < datetime('now', ?)`).bind(`-${PENDING_PURGE_DAYS} days`).run();
  await db.prepare(`DELETE FROM login_tokens WHERE expires_at < ?`).bind(t - 86_400).run();
  await db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(t).run();
  await db.prepare(`DELETE FROM mail_log WHERE created_at < ?`).bind(t - 2 * 86_400).run();
  await db.prepare(`UPDATE users SET ip_hash = NULL WHERE ip_hash IS NOT NULL AND created_at < datetime('now', ?)`).bind(`-${IP_HASH_RETENTION_DAYS} days`).run();
}

/**
 * The limits shared by both flows, checked in a fixed order that never depends on the
 * address: global cap, then IP, then per-address. Returns the address hash and whether the
 * per-address limit is already used up (answered silently, like a success).
 */
async function checkLimits(ctx: RequestContext, email: string): Promise<{ toHash: string; ipHash: string; blocked: "global" | "ip" | "email" | null }> {
  const { db, now } = ctx;
  const t = nowS(now);
  const toHash = await hashEmail(email, ctx.salt);
  const ipHash = await hashIp(ctx.ip, ctx.salt);
  if ((await count(db, `SELECT COUNT(*) AS n FROM mail_log WHERE sent = 1 AND created_at > ?`, t - 86_400)) >= LIMITS.globalDay)
    return { toHash, ipHash, blocked: "global" };
  if ((await count(db, `SELECT COUNT(*) AS n FROM mail_log WHERE ip_hash = ? AND created_at > ?`, ipHash, t - 3_600)) >= LIMITS.perIpHour)
    return { toHash, ipHash, blocked: "ip" };
  const recent = await count(db, `SELECT COUNT(*) AS n FROM mail_log WHERE to_hash = ? AND created_at > ?`, toHash, t - 900);
  const daily = await count(db, `SELECT COUNT(*) AS n FROM mail_log WHERE to_hash = ? AND created_at > ?`, toHash, t - 86_400);
  return { toHash, ipHash, blocked: recent >= LIMITS.perEmail15m || daily >= LIMITS.perEmailDay ? "email" : null };
}

async function logAttempt(ctx: RequestContext, kind: "register" | "login", toHash: string, ipHash: string, sent: boolean): Promise<void> {
  await ctx.db
    .prepare(`INSERT INTO mail_log (kind, to_hash, ip_hash, sent, created_at) VALUES (?, ?, ?, ?, ?)`)
    .bind(kind, toHash, ipHash, sent ? 1 : 0, nowS(ctx.now))
    .run();
}

async function findUser(db: D1Database, email: string): Promise<UserRow | null> {
  return db.prepare(`SELECT id, status FROM users WHERE email = ?`).bind(email).first<UserRow>();
}

/** `email` must already be normalised and `displayName` cleaned. */
export async function requestRegistration(ctx: RequestContext, email: string, displayName: string): Promise<RequestOutcome> {
  const { db, now } = ctx;
  await purgeExpired(db, now);
  // Names are public, so "taken" says nothing about the address. It is checked before any
  // address-dependent step and against every live account, so it cannot be used to probe.
  const taken = await db.prepare(`SELECT 1 AS x FROM users WHERE display_name = ? COLLATE NOCASE AND status <> 'deleted'`).bind(displayName).first();
  if (taken) return { kind: "name_taken" };

  const lim = await checkLimits(ctx, email);
  if (lim.blocked === "global") return { kind: "mail_capped" };
  if (lim.blocked === "ip") return { kind: "ip_limited" };
  if (lim.blocked === "email") {
    await logAttempt(ctx, "register", lim.toHash, lim.ipHash, false);
    return { kind: "accepted" };
  }

  const existing = await findUser(db, email);
  let mail: MailMessage | undefined;
  try {
    if (!existing) {
      await db
        .prepare(`INSERT INTO users (email, display_name, status, terms_version, ip_hash) VALUES (?, ?, 'pending', ?, ?)`)
        .bind(email, displayName, TERMS_VERSION, lim.ipHash)
        .run();
      const user = await findUser(db, email);
      if (user) mail = confirmRegistrationEmail(email, linkFor(ctx.origin, await issueToken(db, user.id, "register", lim.ipHash, now)));
    } else if (existing.status === "pending") {
      await db.prepare(`UPDATE users SET display_name = ?, terms_version = ? WHERE id = ?`).bind(displayName, TERMS_VERSION, existing.id).run();
      mail = confirmRegistrationEmail(email, linkFor(ctx.origin, await issueToken(db, existing.id, "register", lim.ipHash, now)));
    } else if (existing.status === "active" || existing.status === "suspended") {
      // Already registered: send a sign-in link instead and say nothing different.
      mail = signInEmail(email, linkFor(ctx.origin, await issueToken(db, existing.id, "login", lim.ipHash, now)));
    }
    // banned: nothing is sent.
  } catch (e) {
    // A race on the unique index (two requests for one address): treat as accepted.
    console.error("register failed", e);
  }
  await logAttempt(ctx, "register", lim.toHash, lim.ipHash, !!mail);
  return mail ? { kind: "accepted", mail } : { kind: "accepted" };
}

export async function requestSignIn(ctx: RequestContext, email: string): Promise<RequestOutcome> {
  const { db, now } = ctx;
  await purgeExpired(db, now);
  const lim = await checkLimits(ctx, email);
  if (lim.blocked === "global") return { kind: "mail_capped" };
  if (lim.blocked === "ip") return { kind: "ip_limited" };
  if (lim.blocked === "email") {
    await logAttempt(ctx, "login", lim.toHash, lim.ipHash, false);
    return { kind: "accepted" };
  }
  const user = await findUser(db, email);
  let mail: MailMessage | undefined;
  if (user?.status === "active" || user?.status === "suspended")
    mail = signInEmail(email, linkFor(ctx.origin, await issueToken(db, user.id, "login", lim.ipHash, now)));
  else if (user?.status === "pending")
    // Never confirmed: a new confirmation link, so a lost first email is recoverable.
    mail = confirmRegistrationEmail(email, linkFor(ctx.origin, await issueToken(db, user.id, "register", lim.ipHash, now)));
  await logAttempt(ctx, "login", lim.toHash, lim.ipHash, !!mail);
  return mail ? { kind: "accepted", mail } : { kind: "accepted" };
}

/** Read-only look at a token, for the confirm page. Does not use it up. */
export async function peekToken(db: D1Database, token: string, now: number): Promise<boolean> {
  const row = await db
    .prepare(`SELECT 1 AS ok FROM login_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`)
    .bind(await sha256Hex(token), nowS(now))
    .first();
  return !!row;
}

export interface ConsumedToken {
  userId: number;
  purpose: "register" | "login";
}

/**
 * Use a token up. The UPDATE is the only gate: it matches an unused, unexpired token and
 * `changes` must be exactly 1, so of two simultaneous requests only one can win.
 */
export async function consumeToken(db: D1Database, token: string, now: number): Promise<ConsumedToken | null> {
  const hash = await sha256Hex(token);
  const t = nowS(now);
  const r = await db
    .prepare(`UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`)
    .bind(t, hash, t)
    .run();
  if (r.meta.changes !== 1) return null;
  const row = await db.prepare(`SELECT user_id, purpose FROM login_tokens WHERE token_hash = ?`).bind(hash).first<{ user_id: number; purpose: "register" | "login" }>();
  return row ? { userId: row.user_id, purpose: row.purpose } : null;
}

/**
 * After a token is used: activate a pending account (the double opt-in completes here) and
 * record the sign-in. Returns false for accounts that may not sign in (banned, deleted).
 */
export async function completeSignIn(db: D1Database, userId: number): Promise<boolean> {
  const u = await db.prepare(`SELECT status FROM users WHERE id = ?`).bind(userId).first<{ status: string }>();
  if (!u || (u.status !== "pending" && u.status !== "active" && u.status !== "suspended")) return false;
  if (u.status === "pending")
    await db.prepare(`UPDATE users SET status = 'active', confirmed_at = datetime('now'), last_login_at = datetime('now') WHERE id = ? AND status = 'pending'`).bind(userId).run();
  else await db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).bind(userId).run();
  return true;
}
