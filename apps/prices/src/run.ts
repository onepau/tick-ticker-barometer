// A capture run: fetch every active reference page (or a filtered subset), parse
// it with its adapter, store the evidence in R2 and append one price snapshot per
// page. Domains run side by side; within a domain requests are serial and paced
// by the PoliteFetcher.
//
// Cron runs are resumable: each invocation picks up the open run of the current
// capture period (src/calendar.ts) and skips pages that already have a snapshot in
// it, until none are left. Manual runs (POST /api/run) are closed at the end of
// their invocation.

import {
  countRunSnapshots,
  finishCaptureRun,
  findCaptureRunSince,
  findOpenCaptureRun,
  getCaptureRun,
  hasManualBrandCapture,
  insertPriceSnapshot,
  listCaptureTargets,
  recordRobotsCheck,
  startCaptureRun,
  storeRunReport,
  upsertPriceSource,
  type CaptureTarget,
  type CaptureTargetFilter,
  type CaptureTrigger,
  type PriceStatus,
  type RunProblem,
} from "@baromontres/shared";
import { periodFor } from "./calendar.ts";
import { adapterFor, fetchPrice, type PriceResult } from "./adapters/index.ts";
import { evidenceDocument } from "./extract.ts";
import { evidenceKey, putEvidence } from "./evidence.ts";
import { PoliteFetcher, type PoliteFetcherOptions } from "./polite-fetch.ts";

export interface RunOptions {
  trigger: CaptureTrigger;
  filter?: Omit<CaptureTargetFilter, "excludeRunId">;
  fetcher?: PoliteFetcherOptions;
  now?: () => Date;
  /**
   * At most this many domains per invocation (default: all). On the Workers Free
   * plan (50 outgoing requests, 10 ms CPU) the cron works one domain at a time, so
   * the request budget goes on pages rather than on every domain's robots.txt.
   */
  maxHosts?: number;
  /** Which domain the window starts at; the cron passes a counter so domains rotate. */
  hostOffset?: number;
}

/** The domains to work this invocation: all, or a rotating window of `max`. */
export function pickHosts(hosts: string[], max?: number, offset = 0): string[] {
  const sorted = [...hosts].sort();
  if (!max || max >= sorted.length) return sorted;
  const start = ((Math.floor(offset) % sorted.length) + sorted.length) % sorted.length;
  return Array.from({ length: max }, (_, i) => sorted[(start + i) % sorted.length]!);
}

export interface RunReport {
  runId: number;
  resumed: boolean;
  finished: boolean;
  attempted: number;
  remaining: number;
  counts: Record<string, number>;
  /** Pages whose price was not read, with the reason. */
  problems: { url: string; status: string; message: string; reference_id?: number; market_code?: string }[];
  /** Retailer prices that do not count yet (no manual brand capture). */
  unconfirmedRetailer: string[];
  requests: number;
  results: { target: CaptureTarget; result: PriceResult }[];
}

/** Pages with an adapter; scheduled runs also leave out the sites marked notScheduled. */
const runnable = (ts: CaptureTarget[], trigger: CaptureTrigger) =>
  ts.filter((t) => {
    const a = adapterFor(t.url, t.adapter_key);
    return a !== null && !(trigger === "cron" && a.notScheduled);
  });

/** Statuses the fetcher reports when the page was not reached in this invocation. */
const DEFERRED = new Set(["budget", "rate_limited", "robots_unavailable"]);

export async function runCapture(
  db: D1Database,
  bucket: R2Bucket,
  o: RunOptions,
): Promise<RunReport> {
  const now = o.now ?? (() => new Date());
  const { runId, resumed, done } = await openRun(db, o.trigger, o.filter, now());
  if (done) {
    // No capture period is open, or its run already finished: nothing to do.
    return { runId, resumed, finished: true, attempted: 0, remaining: 0, counts: await countRunSnapshots(db, runId), problems: [], unconfirmedRetailer: [], requests: 0, results: [] };
  }
  const fetcher = new PoliteFetcher(o.fetcher);
  const targets = runnable(await listCaptureTargets(db, { ...o.filter, excludeRunId: runId }), o.trigger);
  const problems: RunReport["problems"] = [];
  const unconfirmed = new Set<string>();
  const results: RunReport["results"] = [];
  const robotsRecorded = new Set<string>();
  let attempted = 0;
  let deferred = 0;

  // Group by host so each domain is worked through in order, all domains at once.
  const byHost = new Map<string, CaptureTarget[]>();
  for (const t of targets) {
    const host = new URL(t.url).host;
    byHost.set(host, [...(byHost.get(host) ?? []), t]);
  }

  const hosts = pickHosts([...byHost.keys()], o.maxHosts, o.hostOffset);
  await Promise.all(
    hosts.map(async (host) => {
      const list = byHost.get(host)!;
      for (const t of list) {
        const adapter = adapterFor(t.url, t.adapter_key)!;
        attempted++;
        const result = await fetchPrice(
          adapter,
          { refCode: t.ref_code, brandSlug: t.brand_slug, url: t.url },
          t.market_code,
          fetcher,
        );
        if (!robotsRecorded.has(host) && result.fetchStatus !== "budget" && result.fetchStatus !== "robots_unavailable") {
          robotsRecorded.add(host);
          const rules = await fetcher.robots(host);
          await recordRobotsCheck(db, t.source, !rules.blockedReason, rules, now().toISOString());
        }
        if (DEFERRED.has(result.fetchStatus)) {
          // Not reached this time: leave it for the next invocation of the run.
          deferred++;
          problems.push({ url: t.url, status: result.fetchStatus, message: result.message ?? "" });
          // Both hold for the whole domain until the next invocation.
          if (result.fetchStatus === "budget" || result.fetchStatus === "robots_unavailable") break;
          continue;
        }
        results.push({ target: t, result });
        let evidence: { key: string; hash: string } | null = null;
        if (result.evidenceParts.length > 0) {
          const doc = evidenceDocument(
            {
              url: t.url,
              final_url: result.finalUrl,
              captured_at: now().toISOString(),
              run: runId,
              reference: t.reference_slug,
              market: t.market_code,
              source: t.source,
              status: result.status,
              price_text: result.priceText,
              tax_label: result.taxLabel,
              user_agent: fetcher.userAgent,
            },
            result.evidenceParts,
          );
          evidence = await putEvidence(
            bucket,
            evidenceKey({ runId, brandSlug: t.brand_slug, refCode: t.ref_code, market: t.market_code, source: t.source.startsWith("retailer:") ? t.source : undefined }),
            doc,
            { run: String(runId), url: t.url, source: t.source },
          );
        }
        await writeSnapshot(db, t, runId, now(), {
          status: result.status,
          amountMinor: result.amountMinor,
          url: result.finalUrl ?? t.url,
          evidence,
          taxLabel: result.taxLabel,
        });
        if (result.taxLabel) {
          await upsertPriceSource(db, {
            brand_id: t.brand_id,
            market_code: t.market_code,
            source: t.source,
            method: "fetch",
            adapter_key: adapter.key,
            tax_label: result.taxLabel,
          });
        }
        if (result.status !== "ok") {
          problems.push({ url: t.url, status: result.status, message: result.message ?? "", reference_id: t.reference_id, market_code: t.market_code });
        }
        if (t.source.startsWith("retailer:") && result.status === "ok" && !(await hasManualBrandCapture(db, t.reference_id))) {
          unconfirmed.add(`${t.reference_slug} ${t.market_code} (${t.source})`);
        }
      }
    }),
  );

  // Every result wrote a snapshot; deferred pages wrote none. Counting here instead of
  // listing the targets a second time halves the rows each firing reads.
  const remaining = targets.length - results.length;
  const counts = await countRunSnapshots(db, runId);
  // Manual runs close now; cron runs close when nothing is left.
  const finished = o.trigger === "manual" || remaining === 0;
  const prior = await getCaptureRun(db, runId);
  const priorErrors = prior?.errors ? (JSON.parse(prior.errors) as RunProblem[]) : [];
  // A page can be put off many times in one run: log each reason once.
  const logged = new Set(priorErrors.map((p) => `${p.status} ${p.url} ${p.message}`));
  const fresh = problems.filter((p) => !DEFERRED.has(p.status) || !logged.has(`${p.status} ${p.url} ${p.message}`));
  const errors = [
    ...priorErrors,
    ...fresh.map((p) => ({ ...p, at: now().toISOString() })),
    ...[...unconfirmed].map((u) => ({ status: "retailer_unconfirmed", message: `no manual brand capture yet: ${u}` })),
  ];
  const allCounts = { ...counts, remaining, requests: fetcher.requestsMade, deferred };
  await db
    .prepare(`UPDATE capture_runs SET counts = ?, errors = ? WHERE id = ?`)
    .bind(JSON.stringify(allCounts), JSON.stringify(errors), runId)
    .run();
  if (finished) {
    // The report holds back suspect prices, so a cron run counts as finished only once
    // it is stored: if it fails, the run stays open and the next firing tries again.
    try {
      await reportRun(db, runId, o.trigger, o.filter, errors, now());
    } catch (e) {
      if (o.trigger === "cron") throw e;
      console.error(`run ${runId}: report failed`, e);
    }
    await finishCaptureRun(db, runId, allCounts, errors, now().toISOString());
  }
  return {
    runId,
    resumed,
    finished,
    attempted,
    remaining,
    counts,
    problems,
    unconfirmedRetailer: [...unconfirmed],
    requests: fetcher.requestsMade,
    results,
  };
}

/** Validation report: coverage, changes since the previous capture, outliers. */
async function reportRun(db: D1Database, runId: number, trigger: CaptureTrigger, filter: RunOptions["filter"], errors: RunProblem[], now: Date): Promise<void> {
  const scope = runnable(await listCaptureTargets(db, filter ?? {}), trigger);
  await storeRunReport(
    db,
    runId,
    scope.map((t) => ({ reference_id: t.reference_id, market_code: t.market_code, brand_slug: t.brand_slug })),
    errors,
    now,
  );
}

/** Closes a cron run its period left unfinished; missing pages show as not_attempted. */
async function closeStaleRun(db: D1Database, filter: RunOptions["filter"], now: Date): Promise<void> {
  const stale = await findOpenCaptureRun(db, "cron");
  if (!stale) return;
  const errors = stale.errors ? (JSON.parse(stale.errors) as RunProblem[]) : [];
  try {
    await reportRun(db, stale.id, "cron", filter, errors, now);
  } catch (e) {
    // Do not hold up the new period.
    console.error(`run ${stale.id}: report failed`, e);
  }
  const counts = await countRunSnapshots(db, stale.id);
  await finishCaptureRun(db, stale.id, { ...counts, closed_unfinished: 1 }, errors, now.toISOString());
}

/**
 * Cron: resume the open run of the current capture period, or start one if the
 * period has none. An open run from an earlier period is closed first, with its
 * report. Outside a period, or once the period's run has finished, nothing starts
 * (one D1 query). Manual: always a fresh run.
 */
async function openRun(db: D1Database, trigger: CaptureTrigger, filter: RunOptions["filter"], now: Date): Promise<{ runId: number; resumed: boolean; done: boolean }> {
  if (trigger === "cron") {
    const period = periodFor(now);
    if (!period) {
      await closeStaleRun(db, filter, now);
      return { runId: 0, resumed: false, done: true };
    }
    const inPeriod = await findCaptureRunSince(db, "cron", period);
    if (inPeriod) return { runId: inPeriod.id, resumed: true, done: inPeriod.finished_at !== null };
    await closeStaleRun(db, filter, now);
  }
  return { runId: await startCaptureRun(db, trigger, now.toISOString()), resumed: false, done: false };
}

async function writeSnapshot(
  db: D1Database,
  t: CaptureTarget,
  runId: number,
  at: Date,
  r: {
    status: PriceStatus;
    amountMinor?: number | null;
    url?: string;
    evidence?: { key: string; hash: string } | null;
    taxLabel?: string | null;
  },
): Promise<void> {
  await insertPriceSnapshot(db, {
    reference_id: t.reference_id,
    market_code: t.market_code,
    amount_minor: r.status === "ok" ? (r.amountMinor ?? null) : null,
    currency: t.currency,
    status: r.status,
    captured_at: at.toISOString(),
    source_url: r.url ?? t.url,
    evidence_key: r.evidence?.key ?? null,
    content_hash: r.evidence?.hash ?? null,
    run_id: runId,
    source: t.source,
    method: "fetch",
    tax_label: r.taxLabel ?? null,
  });
}
