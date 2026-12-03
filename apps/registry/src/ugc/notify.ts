/**
 * Optional "approved / rejected" emails (opt-in, users.notify_decisions = 1).
 *
 * They go through the same Mailer as sign-in links and count against the same global daily
 * cap (mail_log rows with sent = 1, LIMITS.globalDay = 80 against Resend's 100 a day). When
 * the cap is reached, or anything fails, the notice is skipped silently: it is a courtesy,
 * and the decision is always visible on the account page. Notices are logged with
 * to_hash = ip_hash = '-' so they never count against the reader's own sign-in limits.
 */
import { LIMITS } from "../auth/service.ts";
import { createMailer, type MailEnv } from "../mail/index.ts";
import { decisionEmail } from "../mail/templates.ts";

export type NoticeKind = "price" | "comment";

/** Returns true when an email went out. Never throws. */
export async function notifyDecision(
  env: MailEnv & { DB: D1Database },
  kind: NoticeKind,
  id: number,
  decision: "approved" | "rejected",
  reason: string | null,
  origin: string,
  now = Date.now(),
): Promise<boolean> {
  try {
    const row =
      kind === "price"
        ? await env.DB
            .prepare(`SELECT u.email, u.status, u.notify_decisions AS n, 'price report for ' || coalesce(p.brand_text, '') || ' ' || coalesce(p.reference_text, '') AS what FROM user_prices p JOIN users u ON u.id = p.user_id WHERE p.id = ?`)
            .bind(id)
            .first<{ email: string | null; status: string; n: number; what: string }>()
        : await env.DB
            .prepare(`SELECT u.email, u.status, u.notify_decisions AS n, 'comment on ' || r.ref_code AS what FROM comments c JOIN users u ON u.id = c.user_id JOIN watch_references r ON r.id = c.reference_id WHERE c.id = ?`)
            .bind(id)
            .first<{ email: string | null; status: string; n: number; what: string }>();
    if (!row || row.n !== 1 || !row.email || (row.status !== "active" && row.status !== "suspended")) return false;
    const mailer = createMailer(env);
    if (!mailer) return false;
    const t = Math.floor(now / 1000);
    // Reserve a slot first (counts as sent), so parallel decisions cannot overshoot the cap together.
    const slot = await env.DB
      .prepare(
        `INSERT INTO mail_log (kind, to_hash, ip_hash, sent, created_at)
         SELECT 'notice', '-', '-', 1, ?1 WHERE (SELECT COUNT(*) FROM mail_log WHERE sent = 1 AND created_at > ?1 - 86400) < ?2
         RETURNING id`,
      )
      .bind(t, LIMITS.globalDay)
      .first<{ id: number }>();
    if (!slot) return false;
    try {
      await mailer.send(decisionEmail(row.email, row.what.trim(), decision, reason, `${origin}/account`));
      return true;
    } catch {
      await env.DB.prepare(`UPDATE mail_log SET sent = 0 WHERE id = ?`).bind(slot.id).run();
      return false;
    }
  } catch (e) {
    console.error("decision notice failed", e instanceof Error ? e.message : "error");
    return false;
  }
}

export async function setNotify(db: D1Database, userId: number, on: boolean): Promise<void> {
  await db.prepare(`UPDATE users SET notify_decisions = ? WHERE id = ?`).bind(on ? 1 : 0, userId).run();
}
