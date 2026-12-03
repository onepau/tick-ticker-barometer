/** The account page's data operations: rename, export, delete. */
import { eraseUserContent, exportUserContent } from "./user-content.ts";
import { cleanDisplayName } from "./validate.ts";
import type { SessionUser } from "./session.ts";

export const DELETED_NAME = "Deleted reader";
export const DELETE_PHRASE = "delete my account";

export type RenameResult = { ok: true; name: string } | { ok: false; error: string };

export async function renameUser(db: D1Database, userId: number, raw: unknown): Promise<RenameResult> {
  const v = cleanDisplayName(raw);
  if (!v.ok) return v;
  const taken = await db
    .prepare(`SELECT 1 AS x FROM users WHERE display_name = ? COLLATE NOCASE AND status <> 'deleted' AND id <> ?`)
    .bind(v.name, userId)
    .first();
  if (taken) return { ok: false, error: "That display name is already taken." };
  try {
    await db.prepare(`UPDATE users SET display_name = ? WHERE id = ?`).bind(v.name, userId).run();
  } catch {
    return { ok: false, error: "That display name is already taken." };
  }
  return { ok: true, name: v.name };
}

export async function exportAccount(db: D1Database, user: SessionUser, now: Date): Promise<object> {
  const sessions = await db
    .prepare(`SELECT issued_at, last_seen_at, expires_at FROM sessions WHERE user_id = ? ORDER BY issued_at`)
    .bind(user.id)
    .all<{ issued_at: number; last_seen_at: number; expires_at: number }>();
  const iso = (s: number) => new Date(s * 1000).toISOString();
  return {
    exported_at: now.toISOString(),
    account: {
      email: user.email,
      display_name: user.display_name,
      status: user.status,
      registered_at: user.created_at,
      confirmed_at: user.confirmed_at,
      last_login_at: user.last_login_at,
      terms_version: user.terms_version,
    },
    sessions: sessions.results.map((s) => ({ signed_in_at: iso(s.issued_at), last_seen_at: iso(s.last_seen_at), expires_at: iso(s.expires_at) })),
    ...(await exportUserContent(db, user.id)),
  };
}

/**
 * Erase the reader. Content goes first (see user-content.ts), then sessions and tokens, then
 * the account row is anonymised: the address is cleared so it can register again, the
 * name becomes "Deleted reader". Mail-log hashes of the address are removed as well.
 */
export async function deleteAccount(db: D1Database, user: SessionUser, emailHash: string | null, bucket?: R2Bucket): Promise<void> {
  await eraseUserContent(db, user.id, bucket);
  await db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(user.id).run();
  await db.prepare(`DELETE FROM login_tokens WHERE user_id = ?`).bind(user.id).run();
  if (emailHash) await db.prepare(`DELETE FROM mail_log WHERE to_hash = ?`).bind(emailHash).run();
  await db
    .prepare(`UPDATE users SET email = NULL, display_name = ?, status = 'deleted', ip_hash = NULL, last_login_at = NULL WHERE id = ?`)
    .bind(DELETED_NAME, user.id)
    .run();
}
