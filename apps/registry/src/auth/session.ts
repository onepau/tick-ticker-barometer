/**
 * Sessions. The cookie holds 32 random bytes; the database holds only their SHA-256.
 * Idle expiry 30 days, absolute expiry 90 days from sign-in. The row is replaced
 * ("rotated") when it is 24 hours old, and last_seen_at is written at most hourly.
 */
import { TOKEN_SHAPE, randomToken, sha256Hex } from "./crypto.ts";

export const COOKIE_NAME = "__Host-tt_sid";
export const IDLE_S = 30 * 86_400;
export const ABSOLUTE_S = 90 * 86_400;
export const ROTATE_AFTER_S = 86_400;
export const TOUCH_AFTER_S = 3_600;
/** A rotated-out session still works briefly so that two in-flight requests do not log the reader out. */
export const ROTATION_GRACE_S = 60;

export interface SessionUser {
  id: number;
  email: string | null;
  display_name: string;
  status: string;
  created_at: string;
  confirmed_at: string | null;
  last_login_at: string | null;
  terms_version: string | null;
  /** 1 = opted in to approve / reject emails (migration 0017). */
  notify_decisions?: number;
}

export interface Session {
  /** Hash of the cookie value (the database id). */
  id: string;
  user: SessionUser;
  /** Present when the session was rotated: the response must set this cookie. */
  setCookie?: string;
}

export function cookieHeader(value: string, maxAgeS: number): string {
  return `${COOKIE_NAME}=${value}; Max-Age=${Math.max(0, Math.floor(maxAgeS))}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}

export const clearCookieHeader = (): string => cookieHeader("", 0);

export function readCookie(header: string | null | undefined): string | null {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]*)`).exec(header ?? "");
  return m && TOKEN_SHAPE.test(m[1]!) ? m[1]! : null;
}

export async function createSession(db: D1Database, userId: number, nowS: number): Promise<{ cookie: string }> {
  const token = randomToken();
  const expires = nowS + ABSOLUTE_S;
  await db
    .prepare(`INSERT INTO sessions (id, user_id, created_at, issued_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(await sha256Hex(token), userId, nowS, nowS, nowS, expires)
    .run();
  return { cookie: cookieHeader(token, ABSOLUTE_S) };
}

interface Row extends SessionUser {
  sid: string;
  s_created: number;
  s_issued: number;
  s_seen: number;
  s_expires: number;
}

/** The live session for a cookie value, or null. Touches and rotates as needed. */
export async function loadSession(db: D1Database, cookieValue: string | null, nowS: number): Promise<Session | null> {
  if (!cookieValue) return null;
  const sid = await sha256Hex(cookieValue);
  const r = await db
    .prepare(
      `SELECT s.id AS sid, s.created_at AS s_created, s.issued_at AS s_issued, s.last_seen_at AS s_seen, s.expires_at AS s_expires,
              u.id, u.email, u.display_name, u.status, u.created_at, u.confirmed_at, u.last_login_at, u.terms_version, u.notify_decisions
         FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    )
    .bind(sid)
    .first<Row>();
  if (!r) return null;
  if (nowS >= r.s_expires || nowS - r.s_seen >= IDLE_S) return null;
  if (r.status !== "active" && r.status !== "suspended") return null;
  const user: SessionUser = {
    id: r.id, email: r.email, display_name: r.display_name, status: r.status,
    created_at: r.created_at, confirmed_at: r.confirmed_at, last_login_at: r.last_login_at, terms_version: r.terms_version, notify_decisions: r.notify_decisions ?? 0,
  };

  if (nowS - r.s_created >= ROTATE_AFTER_S) {
    const token = randomToken();
    const newId = await sha256Hex(token);
    await db
      .prepare(`INSERT INTO sessions (id, user_id, created_at, issued_at, last_seen_at, expires_at, rotated_from) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(newId, user.id, nowS, r.s_issued, nowS, r.s_expires, sid)
      .run();
    await db.prepare(`UPDATE sessions SET expires_at = ? WHERE id = ?`).bind(Math.min(r.s_expires, nowS + ROTATION_GRACE_S), sid).run();
    return { id: newId, user, setCookie: cookieHeader(token, r.s_expires - nowS) };
  }
  if (nowS - r.s_seen >= TOUCH_AFTER_S) await db.prepare(`UPDATE sessions SET last_seen_at = ? WHERE id = ?`).bind(nowS, sid).run();
  return { id: sid, user };
}

export async function endSession(db: D1Database, sessionId: string): Promise<void> {
  await db.prepare(`DELETE FROM sessions WHERE id = ?`).bind(sessionId).run();
}

/** "Sign out everywhere". */
export async function endAllSessions(db: D1Database, userId: number): Promise<void> {
  await db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(userId).run();
}
