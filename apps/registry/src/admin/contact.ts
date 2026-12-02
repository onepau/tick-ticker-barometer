/** Queries behind the contact inbox in /admin. */
export interface ContactRow {
  id: number;
  created_at: string;
  name: string | null;
  email: string | null;
  page: string | null;
  message: string;
  status: "new" | "done";
}

export const INBOX_PAGE_SIZE = 50;

export async function countContact(db: D1Database): Promise<{ new: number; done: number }> {
  const { results } = await db
    .prepare(`SELECT status, COUNT(*) AS n FROM contact_messages GROUP BY status`)
    .all<{ status: string; n: number }>();
  const n = (s: string) => results.find((r) => r.status === s)?.n ?? 0;
  return { new: n("new"), done: n("done") };
}

export async function listContact(
  db: D1Database,
  status: "new" | "done" | "all",
  page: number,
): Promise<{ rows: ContactRow[]; total: number }> {
  const where = status === "all" ? "" : "WHERE status = ?";
  const args = status === "all" ? [] : [status];
  const total =
    (await db.prepare(`SELECT COUNT(*) AS n FROM contact_messages ${where}`).bind(...args).first<{ n: number }>())?.n ?? 0;
  const { results } = await db
    .prepare(`SELECT id, created_at, name, email, page, message, status FROM contact_messages ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .bind(...args, INBOX_PAGE_SIZE, (page - 1) * INBOX_PAGE_SIZE)
    .all<ContactRow>();
  return { rows: results, total };
}

export const getContact = (db: D1Database, id: number) =>
  db
    .prepare(`SELECT id, created_at, name, email, page, message, status FROM contact_messages WHERE id = ?`)
    .bind(id)
    .first<ContactRow>();

export async function setContactStatus(db: D1Database, id: number, status: "new" | "done"): Promise<boolean> {
  const r = await db.prepare(`UPDATE contact_messages SET status = ? WHERE id = ? AND status <> ?`).bind(status, id, status).run();
  return r.meta.changes === 1;
}

export async function deleteContact(db: D1Database, id: number): Promise<boolean> {
  const r = await db.prepare(`DELETE FROM contact_messages WHERE id = ?`).bind(id).run();
  return r.meta.changes === 1;
}
