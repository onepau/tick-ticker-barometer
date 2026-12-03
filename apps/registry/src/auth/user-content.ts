/**
 * Everything a reader has contributed besides the account itself: the one place where
 * "download my data" and "delete my account" learn about new kinds of content.
 *
 * U1 (this file's author) knows only users, sessions and tokens. U3 (reader prices) and
 * U4 (comments) extend these two functions, each in its own marked block:
 *   - export: add the reader's rows to the returned object;
 *   - erase: comments are deleted, approved prices are anonymised (user_id set to NULL,
 *     shown as "a reader"), photos removed. Erase content BEFORE the account row is
 *     anonymised: the steps are idempotent, so a half-finished deletion can be repeated.
 */

import { deletePhoto } from "../ugc/photo.ts";

/** Extra sections for the JSON export, keyed by section name. */
export async function exportUserContent(db: D1Database, userId: number): Promise<Record<string, unknown>> {
  const sections: Record<string, unknown> = {};

  // U3 (reader prices): everything the reader sent, whatever its status.
  sections.prices = (
    await db
      .prepare(
        `SELECT p.id, p.created_at, p.status, p.brand_text, p.reference_text, p.model_text, p.amount_minor, p.currency, p.market,
                p.source_url, p.source_text, p.seen_on, p.reject_reason, p.photo_key IS NOT NULL AS has_photo, r.slug AS matched_reference
           FROM user_prices p LEFT JOIN watch_references r ON r.id = p.reference_id
          WHERE p.user_id = ? ORDER BY p.id`,
      )
      .bind(userId)
      .all()
  ).results;

  // U4 (comments): the reader's comments (not deleted ones) and the reports they made.
  try {
    const { results } = await db
      .prepare(
        `SELECT c.id, r.slug AS reference, c.body, c.status, c.reject_reason, c.created_at, c.edited_at
           FROM comments c JOIN watch_references r ON r.id = c.reference_id
          WHERE c.user_id = ? AND c.status <> 'deleted' ORDER BY c.id`,
      )
      .bind(userId)
      .all();
    const reports = await db
      .prepare(`SELECT comment_id, reason, created_at FROM comment_reports WHERE reporter_id = ? ORDER BY id`)
      .bind(userId)
      .all();
    sections.comments = results;
    sections.comment_reports = reports.results;
  } catch {
    // Migration 0015 not applied: there is nothing to export.
  }

  return sections;
}

/** Remove or anonymise this reader's contributions. Runs before the account is anonymised. */
export async function eraseUserContent(db: D1Database, userId: number, bucket?: R2Bucket): Promise<void> {
  // U5 (photos): every photo goes, including those on approved prices (which stay, without
  // it: the safer privacy choice). Objects first, then the keys; if a delete fails we throw
  // before touching the rows, so repeating the deletion finds the keys again.
  const photos = (await db.prepare(`SELECT id, photo_key FROM user_prices WHERE user_id = ? AND photo_key IS NOT NULL`).bind(userId).all<{ id: number; photo_key: string }>()).results;
  for (const p of photos) if (!(await deletePhoto(bucket, p.photo_key))) throw new Error("photo delete failed");
  await db.prepare(`UPDATE user_prices SET photo_key = NULL, photo_type = NULL WHERE user_id = ? AND photo_key IS NOT NULL`).bind(userId).run();

  // U3 (reader prices): approved prices stay, anonymised ("a reader"); the rest are deleted.
  await db.prepare(`DELETE FROM user_prices WHERE user_id = ? AND status <> 'approved'`).bind(userId).run();
  await db.prepare(`UPDATE user_prices SET user_id = NULL, ip_hash = NULL WHERE user_id = ?`).bind(userId).run();

  // U4 (comments): delete comments and reports by this reader (reports on their comments go with them).
  try {
    await db.prepare(`DELETE FROM comment_reports WHERE reporter_id = ? OR comment_id IN (SELECT id FROM comments WHERE user_id = ?)`).bind(userId, userId).run();
    await db.prepare(`DELETE FROM comments WHERE user_id = ?`).bind(userId).run();
  } catch {
    // Migration 0015 not applied: there is nothing to delete.
  }
}
