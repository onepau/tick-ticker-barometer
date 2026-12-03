/** Queries behind reader comments. Every status change is a guarded UPDATE checked with changes = 1. */
import { REPORT_THRESHOLD } from "./text.ts";
import { flagCountSql } from "../ugc/spam.ts";
import { combinedPendingFull } from "../ugc/limits.ts";

export const PAGE_SIZE = 50;
export const MAX_PENDING_PER_USER = 20;
export const MAX_PER_USER_PER_DAY = 10;
export const MAX_REPORTS_PER_USER_PER_DAY = 20;
export const DELETED_READER = "Deleted reader";
/** SQL: the author may not be suspended or banned (their approved comments are hidden while they are). Needs `u` joined. */
export const AUTHOR_VISIBLE = `(u.id IS NULL OR u.status NOT IN ('suspended', 'banned'))`;

export interface PublicComment {
  id: number;
  created_at: string;
  edited_at: string | null;
  body: string;
  author: string;
}

export interface OwnComment {
  id: number;
  created_at: string;
  edited_at: string | null;
  body: string;
  status: "pending" | "approved" | "rejected";
  reject_reason: string | null;
}

export interface QueueComment {
  id: number;
  created_at: string;
  edited_at: string | null;
  body: string;
  status: string;
  reject_reason: string | null;
  ai_score: number | null;
  ai_label: string | null;
  spam_flags: string | null;
  author: string;
  user_id: number | null;
  ref_slug: string;
  ref_code: string;
  open_reports: number;
  report_reasons: string | null;
}

const AUTHOR = `CASE WHEN u.id IS NULL OR u.status = 'deleted' THEN '${DELETED_READER}' ELSE u.display_name END`;

export const pageCount = (total: number): number => Math.max(1, Math.ceil(total / PAGE_SIZE));

export async function countApproved(db: D1Database, referenceId: number): Promise<number> {
  return (
    (await db.prepare(`SELECT COUNT(*) AS n FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.reference_id = ? AND c.status = 'approved' AND ${AUTHOR_VISIBLE}`).bind(referenceId).first<{ n: number }>())?.n ?? 0
  );
}

/**
 * Approved comments, oldest first within a page. Page 1 holds the newest PAGE_SIZE
 * comments; page 2 the PAGE_SIZE before them, and so on ("older comments").
 */
export async function listApproved(db: D1Database, referenceId: number, page: number): Promise<{ rows: PublicComment[]; total: number }> {
  const total = await countApproved(db, referenceId);
  const { results } = await db
    .prepare(
      `SELECT * FROM (
         SELECT c.id, c.created_at, c.edited_at, c.body, ${AUTHOR} AS author
           FROM comments c LEFT JOIN users u ON u.id = c.user_id
          WHERE c.reference_id = ? AND c.status = 'approved' AND ${AUTHOR_VISIBLE}
          ORDER BY c.id DESC LIMIT ? OFFSET ?) ORDER BY id ASC`,
    )
    .bind(referenceId, PAGE_SIZE, (page - 1) * PAGE_SIZE)
    .all<PublicComment>();
  return { rows: results, total };
}

export async function listOwn(db: D1Database, referenceId: number, userId: number): Promise<OwnComment[]> {
  const { results } = await db
    .prepare(
      `SELECT id, created_at, edited_at, body, status, reject_reason FROM comments
        WHERE reference_id = ? AND user_id = ? AND status IN ('pending', 'approved', 'rejected') ORDER BY id`,
    )
    .bind(referenceId, userId)
    .all<OwnComment>();
  return results;
}

export const getOwn = (db: D1Database, id: number, userId: number, referenceId: number) =>
  db
    .prepare(
      `SELECT id, created_at, edited_at, body, status, reject_reason FROM comments
        WHERE id = ? AND user_id = ? AND reference_id = ? AND status IN ('pending', 'approved', 'rejected')`,
    )
    .bind(id, userId, referenceId)
    .first<OwnComment>();

export type CreateResult = { kind: "created"; id: number } | { kind: "too_many_pending" } | { kind: "daily_limit" };

export async function createComment(
  db: D1Database,
  input: { userId: number; referenceId: number; body: string; ipHash: string; spamFlags?: string | null },
): Promise<CreateResult> {
  const n = await db
    .prepare(
      `SELECT SUM(status = 'pending') AS pending,
              SUM(created_at > datetime('now', '-1 day')) AS today
         FROM comments WHERE user_id = ?`,
    )
    .bind(input.userId)
    .first<{ pending: number | null; today: number | null }>();
  if ((n?.pending ?? 0) >= MAX_PENDING_PER_USER || (await combinedPendingFull(db, input.userId))) return { kind: "too_many_pending" };
  if ((n?.today ?? 0) >= MAX_PER_USER_PER_DAY) return { kind: "daily_limit" };
  const r = await db
    .prepare(`INSERT INTO comments (user_id, reference_id, body, ip_hash, spam_flags) VALUES (?, ?, ?, ?, ?)`)
    .bind(input.userId, input.referenceId, input.body, input.ipHash, input.spamFlags ?? null)
    .run();
  const id = Number((r.meta as { last_row_id?: number }).last_row_id ?? 0);
  return { kind: "created", id };
}

/** Edit own comment: it goes back to pending, and reports about the old text are closed. Returns whether it was public before. */
export async function editComment(db: D1Database, id: number, userId: number, body: string, spamFlags: string | null = null): Promise<{ ok: boolean; wasApproved: boolean }> {
  const before = await db.prepare(`SELECT status FROM comments WHERE id = ? AND user_id = ?`).bind(id, userId).first<{ status: string }>();
  if (!before || before.status === "deleted") return { ok: false, wasApproved: false };
  const r = await db
    .prepare(
      `UPDATE comments SET body = ?, status = 'pending', edited_at = datetime('now'), reject_reason = NULL,
              moderated_by = NULL, moderated_at = NULL, ai_score = NULL, ai_label = NULL, spam_flags = ?
        WHERE id = ? AND user_id = ? AND status = ?`,
    )
    .bind(body, spamFlags, id, userId, before.status)
    .run();
  if (r.meta.changes !== 1) return { ok: false, wasApproved: false };
  await resolveReports(db, id);
  return { ok: true, wasApproved: before.status === "approved" };
}

/** Delete own comment: status deleted, body wiped. Returns whether it had been public. */
export async function deleteOwn(db: D1Database, id: number, userId: number): Promise<{ ok: boolean; wasApproved: boolean }> {
  const before = await db.prepare(`SELECT status FROM comments WHERE id = ? AND user_id = ?`).bind(id, userId).first<{ status: string }>();
  if (!before || before.status === "deleted") return { ok: false, wasApproved: false };
  const r = await db
    .prepare(`UPDATE comments SET status = 'deleted', body = '', reject_reason = NULL, ai_score = NULL, ai_label = NULL, spam_flags = NULL, ip_hash = NULL WHERE id = ? AND user_id = ? AND status = ?`)
    .bind(id, userId, before.status)
    .run();
  if (r.meta.changes !== 1) return { ok: false, wasApproved: false };
  await resolveReports(db, id);
  return { ok: true, wasApproved: before.status === "approved" };
}

export async function resolveReports(db: D1Database, commentId: number): Promise<void> {
  await db.prepare(`UPDATE comment_reports SET resolved_at = datetime('now') WHERE comment_id = ? AND resolved_at IS NULL`).bind(commentId).run();
}

export type ReportResult =
  | { kind: "reported"; hidden: boolean }
  | { kind: "duplicate" }
  | { kind: "own" }
  | { kind: "gone" }
  | { kind: "daily_limit" };

/** A reader reports a public comment. The third distinct open report sends it back to the queue. */
export async function reportComment(db: D1Database, commentId: number, referenceId: number, reporterId: number, reason: string): Promise<ReportResult> {
  const c = await db
    .prepare(`SELECT user_id, status FROM comments WHERE id = ? AND reference_id = ?`)
    .bind(commentId, referenceId)
    .first<{ user_id: number | null; status: string }>();
  if (!c || c.status !== "approved") return { kind: "gone" };
  if (c.user_id === reporterId) return { kind: "own" };
  const today = (await db.prepare(`SELECT COUNT(*) AS n FROM comment_reports WHERE reporter_id = ? AND created_at > datetime('now', '-1 day')`).bind(reporterId).first<{ n: number }>())?.n ?? 0;
  if (today >= MAX_REPORTS_PER_USER_PER_DAY) return { kind: "daily_limit" };
  // The UNIQUE (comment_id, reporter_id) constraint is the real guard; INSERT OR IGNORE keeps it atomic.
  const ins = await db
    .prepare(`INSERT OR IGNORE INTO comment_reports (comment_id, reporter_id, reason) VALUES (?, ?, ?)`)
    .bind(commentId, reporterId, reason || null)
    .run();
  if (ins.meta.changes !== 1) return { kind: "duplicate" };
  const open = (await db.prepare(`SELECT COUNT(*) AS n FROM comment_reports WHERE comment_id = ? AND resolved_at IS NULL`).bind(commentId).first<{ n: number }>())?.n ?? 0;
  let hidden = false;
  if (open >= REPORT_THRESHOLD) {
    const r = await db.prepare(`UPDATE comments SET status = 'pending' WHERE id = ? AND status = 'approved'`).bind(commentId).run();
    hidden = r.meta.changes === 1;
  }
  return { kind: "reported", hidden };
}

// ── Admin ────────────────────────────────────────────────────────────────────

const QUEUE_SELECT = `
  SELECT c.id, c.created_at, c.edited_at, c.body, c.status, c.reject_reason, c.ai_score, c.ai_label, c.spam_flags, c.user_id,
         ${AUTHOR} AS author, r.slug AS ref_slug, r.ref_code AS ref_code,
         (SELECT COUNT(*) FROM comment_reports x WHERE x.comment_id = c.id AND x.resolved_at IS NULL) AS open_reports,
         (SELECT GROUP_CONCAT(x.reason, ' | ') FROM comment_reports x WHERE x.comment_id = c.id AND x.resolved_at IS NULL AND x.reason IS NOT NULL) AS report_reasons
    FROM comments c
    JOIN watch_references r ON r.id = c.reference_id
    LEFT JOIN users u ON u.id = c.user_id`;

export const ADMIN_PAGE_SIZE = 50;

export async function countQueues(db: D1Database): Promise<{ pending: number; reported: number }> {
  const r = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM comments WHERE status = 'pending') AS pending,
              (SELECT COUNT(DISTINCT x.comment_id) FROM comment_reports x JOIN comments c ON c.id = x.comment_id
                WHERE x.resolved_at IS NULL AND c.status IN ('pending', 'approved')) AS reported`,
    )
    .first<{ pending: number; reported: number }>();
  return { pending: r?.pending ?? 0, reported: r?.reported ?? 0 };
}

export type AdminList = "pending" | "approved" | "rejected" | "reported";

export async function listQueue(db: D1Database, which: AdminList, page: number): Promise<{ rows: QueueComment[]; total: number }> {
  const where =
    which === "reported"
      ? `WHERE c.status IN ('pending', 'approved') AND EXISTS (SELECT 1 FROM comment_reports x WHERE x.comment_id = c.id AND x.resolved_at IS NULL)`
      : `WHERE c.status = '${which}'`;
  const total = (await db.prepare(`SELECT COUNT(*) AS n FROM comments c ${where}`).first<{ n: number }>())?.n ?? 0;
  // Reports first (most reported at the top); the pending queue puts the most-flagged first, then the
  // highest AI score (unscored last), then oldest waiting first.
  const order =
    which === "reported"
      ? "open_reports DESC, c.id ASC"
      : which === "pending"
        ? `${flagCountSql("c.spam_flags")} DESC, coalesce(c.ai_score, -1) DESC, c.id ASC`
        : "c.id DESC";
  const { results } = await db
    .prepare(`${QUEUE_SELECT} ${where} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .bind(ADMIN_PAGE_SIZE, (page - 1) * ADMIN_PAGE_SIZE)
    .all<QueueComment>();
  return { rows: results, total };
}

export const getQueueComment = (db: D1Database, id: number) => db.prepare(`${QUEUE_SELECT} WHERE c.id = ?`).bind(id).first<QueueComment>();

export interface Moderated {
  ok: boolean;
  /** Reference slug, to purge its cached page. */
  slug: string | null;
  wasApproved: boolean;
}

async function slugAndStatus(db: D1Database, id: number) {
  return db
    .prepare(`SELECT c.status, r.slug FROM comments c JOIN watch_references r ON r.id = c.reference_id WHERE c.id = ?`)
    .bind(id)
    .first<{ status: string; slug: string }>();
}

/** Approve a pending comment (also closes its open reports). */
export async function approveComment(db: D1Database, id: number, actor: string): Promise<Moderated> {
  const before = await slugAndStatus(db, id);
  if (!before) return { ok: false, slug: null, wasApproved: false };
  const r = await db
    .prepare(`UPDATE comments SET status = 'approved', reject_reason = NULL, moderated_by = ?, moderated_at = datetime('now') WHERE id = ? AND status = 'pending'`)
    .bind(actor, id)
    .run();
  if (r.meta.changes !== 1) return { ok: false, slug: before.slug, wasApproved: false };
  await resolveReports(db, id);
  return { ok: true, slug: before.slug, wasApproved: false };
}

/** Reject a pending or approved comment, with a reason shown to its author. */
export async function rejectComment(db: D1Database, id: number, actor: string, reason: string): Promise<Moderated> {
  const before = await slugAndStatus(db, id);
  if (!before) return { ok: false, slug: null, wasApproved: false };
  const r = await db
    .prepare(`UPDATE comments SET status = 'rejected', reject_reason = ?, moderated_by = ?, moderated_at = datetime('now') WHERE id = ? AND status IN ('pending', 'approved')`)
    .bind(reason, actor, id)
    .run();
  if (r.meta.changes !== 1) return { ok: false, slug: before.slug, wasApproved: false };
  await resolveReports(db, id);
  return { ok: true, slug: before.slug, wasApproved: before.status === "approved" };
}

/** Close open reports without changing the comment ("the reports were wrong"). */
export async function dismissReports(db: D1Database, id: number): Promise<{ ok: boolean }> {
  const r = await db.prepare(`UPDATE comment_reports SET resolved_at = datetime('now') WHERE comment_id = ? AND resolved_at IS NULL`).bind(id).run();
  return { ok: r.meta.changes >= 1 };
}
