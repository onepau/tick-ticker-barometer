/**
 * Changing a reader's status (the admin's suspend / ban / reinstate). Banning also deletes
 * every session of that reader, so they are signed out at once; loadSession already refuses
 * a banned user, this removes the rows too. A suspended reader stays signed in but cannot
 * post, edit or report (every posting route checks status = 'active'). Their approved
 * comments are hidden from public pages while suspended or banned; their prices stay.
 */
import { endAllSessions } from "./session.ts";

export type UserStatusChange = "active" | "suspended" | "banned";

/** Returns false for an unknown, pending or deleted account (those are not moderated this way). */
export async function setUserStatus(db: D1Database, userId: number, to: UserStatusChange): Promise<{ ok: boolean; from?: string }> {
  const cur = await db.prepare(`SELECT status FROM users WHERE id = ?`).bind(userId).first<{ status: string }>();
  if (!cur || !["active", "suspended", "banned"].includes(cur.status)) return { ok: false };
  const r = await db.prepare(`UPDATE users SET status = ? WHERE id = ? AND status = ?`).bind(to, userId, cur.status).run();
  if (r.meta.changes !== 1) return { ok: false };
  if (to === "banned") await endAllSessions(db, userId);
  return { ok: true, from: cur.status };
}
