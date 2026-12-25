// Capture calendar: which "capture period" a cron firing belongs to.
//
// One cron expression fires all day, every day (see wrangler.toml). A firing only
// does work while a capture period is open. A period is identified by its start
// (a UTC midnight); the cron run of a period is resumed across firings until every
// page has a snapshot, and a period gets at most one run.
//
//   - Monthly: the 1st of every month. Open for 3 days, as spare time for rate limits.
//   - Extra dates: the days in EXTRA_RUNS. Same 3 days, cut short by the next period.
//   - Repeated runs: one every N days in REPEAT_RANGES, open until the next one; a
//     run left unfinished is closed when the next period starts.
//
// To add a capture date, add it to EXTRA_RUNS (one day) or REPEAT_RANGES (a stretch
// of days), run `pnpm test`, and redeploy the price Worker. See
// docs/runbooks/price-capture.md.

/** Extra single-day runs, UTC dates (YYYY-MM-DD). 29 December 2026 is the second December run. */
export const EXTRA_RUNS: readonly string[] = ["2026-12-29"];

/**
 * One run every `everyDays` days, inclusive UTC date ranges. 1 to 20 January 2027 dates
 * the January price increases to within two days. A run of about 800 pages takes some
 * 14 hours, too close to a single day once a site or a daily limit holds it up.
 */
export const REPEAT_RANGES: readonly (readonly [from: string, to: string, everyDays: number])[] = [
  ["2027-01-01", "2027-01-20", 2],
];

const DAY_MS = 86_400_000;
/** How long a monthly or extra period stays open for resuming (days). */
const SPAN_DAYS = 3;

const utcDay = (d: string): number => Date.parse(`${d}T00:00:00.000Z`);

interface Candidate {
  start: number;
  days: number;
}

function candidates(now: Date): Candidate[] {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const out: Candidate[] = [{ start: Date.UTC(y, m, 1), days: SPAN_DAYS }];
  for (const d of EXTRA_RUNS) out.push({ start: utcDay(d), days: SPAN_DAYS });
  for (const [from, to, every] of REPEAT_RANGES) {
    const end = utcDay(to) + DAY_MS;
    for (let t = utcDay(from); t < end; t += every * DAY_MS)
      out.push({ start: t, days: Math.min(every, (end - t) / DAY_MS) });
  }
  return out;
}

/**
 * The start (ISO instant) of the capture period `now` falls in, or null when no
 * period is open. The latest start at or before `now` wins, so a later period
 * (the January runs, 29 December) closes the one before it.
 */
export function periodFor(now: Date): string | null {
  const t = now.getTime();
  let best: Candidate | null = null;
  for (const c of candidates(now)) {
    if (c.start <= t && (!best || c.start > best.start)) best = c;
  }
  if (!best || t >= best.start + best.days * DAY_MS) return null;
  return new Date(best.start).toISOString();
}
