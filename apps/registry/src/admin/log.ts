/** moderation_log: the audit trail of every admin action. Never stores record content. */
export interface LogRow {
  id: number;
  created_at: string;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string;
  reason: string | null;
}

export async function logAction(
  db: D1Database,
  actor: string,
  action: string,
  targetType: string,
  targetId: string | number,
  reason: string | null = null,
): Promise<void> {
  await db
    .prepare(`INSERT INTO moderation_log (actor_email, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?)`)
    .bind(actor, action, targetType, String(targetId), reason)
    .run();
}

export const LOG_PAGE_SIZE = 50;

export async function listLog(db: D1Database, page: number): Promise<{ rows: LogRow[]; total: number }> {
  const total = (await db.prepare(`SELECT COUNT(*) AS n FROM moderation_log`).first<{ n: number }>())?.n ?? 0;
  const { results } = await db
    .prepare(`SELECT * FROM moderation_log ORDER BY id DESC LIMIT ? OFFSET ?`)
    .bind(LOG_PAGE_SIZE, (page - 1) * LOG_PAGE_SIZE)
    .all<LogRow>();
  return { rows: results, total };
}
