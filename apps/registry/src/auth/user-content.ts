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

  // U3 (reader prices): sections.prices = ...

  // U4 (comments): sections.comments = ...

  return sections;
}

/** Remove or anonymise this reader's contributions. Runs before the account is anonymised. */
export async function eraseUserContent(db: D1Database, userId: number): Promise<void> {
  void db;
  void userId;

  // U3 (reader prices): anonymise approved prices, delete the rest and their photos.

  // U4 (comments): delete comments and reports by this reader.
}
