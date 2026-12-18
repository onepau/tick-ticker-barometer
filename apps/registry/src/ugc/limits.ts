/**
 * Posting limits, checked before anything is inserted. The counts are plain SELECTs on the
 * content tables (created_at is UTC text), so there is no counter to drift. They are not
 * atomic with the insert: two simultaneous requests could each pass at the limit, which
 * overshoots by at most the number of parallel requests, acceptable for spam control.
 */
export const LIMITS = {
  pricesPerUserDay: 5,
  /** For accounts younger than the `new-account-hours` setting (24 h by default). */
  pricesPerNewUserDay: 2,
  pricesPerIpDay: 20,
  commentsPerUserDay: 10,
  /** Prices and comments waiting for review, together. */
  pendingPerUser: 20,
} as const;

export type LimitHit = "pending" | "user_day" | "ip_day";

export interface Usage {
  pendingPrices: number;
  pendingComments: number;
  pricesToday: number;
  commentsToday: number;
  pricesTodayByIp: number;
}

export async function usage(db: D1Database, userId: number, ipHash: string | null): Promise<Usage> {
  const r = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM user_prices WHERE user_id = ?1 AND status = 'pending') AS pendingPrices,
              (SELECT COUNT(*) FROM comments WHERE user_id = ?1 AND status = 'pending') AS pendingComments,
              (SELECT COUNT(*) FROM user_prices WHERE user_id = ?1 AND created_at > datetime('now', '-1 day')) AS pricesToday,
              (SELECT COUNT(*) FROM comments WHERE user_id = ?1 AND created_at > datetime('now', '-1 day')) AS commentsToday,
              (SELECT COUNT(*) FROM user_prices WHERE ?2 IS NOT NULL AND ip_hash = ?2 AND created_at > datetime('now', '-1 day')) AS pricesTodayByIp`,
    )
    .bind(userId, ipHash)
    .first<Usage>();
  return r ?? { pendingPrices: 0, pendingComments: 0, pricesToday: 0, commentsToday: 0, pricesTodayByIp: 0 };
}

export async function checkPriceLimits(db: D1Database, userId: number, ipHash: string, isNew: boolean): Promise<LimitHit | null> {
  const u = await usage(db, userId, ipHash);
  if (u.pendingPrices + u.pendingComments >= LIMITS.pendingPerUser) return "pending";
  if (u.pricesToday >= (isNew ? LIMITS.pricesPerNewUserDay : LIMITS.pricesPerUserDay)) return "user_day";
  if (u.pricesTodayByIp >= LIMITS.pricesPerIpDay) return "ip_day";
  return null;
}

/** Comments: the per-type cap stays in comments/store.ts; this adds the combined cap. */
export async function combinedPendingFull(db: D1Database, userId: number): Promise<boolean> {
  const u = await usage(db, userId, null);
  return u.pendingPrices + u.pendingComments >= LIMITS.pendingPerUser;
}
