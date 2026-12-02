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

/** Extra sections for the JSON export, keyed by section name. */
export async function exportUserContent(db: D1Database, userId: number): Promise<Record<string, unknown>> {
  const sections: Record<string, unknown> = {};
  void db;
  void userId;

  // U3 (reader prices): everything the reader sent, whatever its status.
  sections.prices = (
    await db
      .prepare(
        `SELECT p.id, p.created_at, p.status, p.brand_text, p.reference_text, p.model_text, p.amount_minor, p.currency, p.market,
                p.source_url, p.source_text, p.seen_on, p.reject_reason, r.slug AS matched_reference
           FROM user_prices p LEFT JOIN watch_references r ON r.id = p.reference_id
          WHERE p.user_id = ? ORDER BY p.id`,
      )
      .bind(userId)
      .all()
  ).results;

  // U4 (comments): sections.comments = ...

  return sections;
}

/** Remove or anonymise this reader's contributions. Runs before the account is anonymised. */
export async function eraseUserContent(db: D1Database, userId: number): Promise<void> {
  void db;
  void userId;

  // U3 (reader prices): approved prices stay, anonymised ("a reader"); the rest are deleted.
  await db.prepare(`DELETE FROM user_prices WHERE user_id = ? AND status <> 'approved'`).bind(userId).run();
  await db.prepare(`UPDATE user_prices SET user_id = NULL, ip_hash = NULL WHERE user_id = ?`).bind(userId).run();

  // U4 (comments): delete comments and reports by this reader.
}
