import { describe, expect, it } from 'vitest';
import { getLatestPrices, getCaptureRun, getRunReport } from '@baromontres/shared';
import { pickHosts, runCapture } from '../src/run.ts';
import { fakeR2, fixture, fixtureNet, seededDb } from './helpers.ts';

const URLS = {
  cartierCH: 'https://www.cartier.com/en-ch/watches/collections/santos-de-cartier/santos-de-cartier-watch-CRWSSA0029',
  cartierUS: 'https://www.cartier.com/en-us/watches/collections/santos-de-cartier/santos-de-cartier-watch-CRWSSA0029.html',
  breitlingFR: 'https://www.breitling.com/fr-fr/watches/navitimer/navitimer-b01-chronograph-43-my22/AB0138211B1A1/',
  buchererCH: 'https://www.bucherer.com/ch/en/rolex/watches/submariner/1335-897-7.html',
};

describe('runCapture end to end (fixtures, fake network and R2)', () => {
  it('captures Cartier and Breitling with evidence, robots and tax labels', async () => {
    const t = seededDb();
    const r2 = fakeR2();
    const net = fixtureNet({
      [URLS.cartierCH]: fixture('cartier-CRWSSA0029-ch.html'),
      [URLS.cartierUS]: fixture('cartier-CRWSSA0029-us.html'),
      [URLS.breitlingFR]: fixture('breitling-AB0138211B1A1-fr.html'),
    });
    const report = await runCapture(t.d1, r2.bucket, {
      trigger: 'manual',
      filter: { brandSlugs: ['cartier', 'breitling'], referenceIds: refIds(t, ['CRWSSA0029', 'AB0138211B1A1']), markets: ['CH', 'US', 'FR'] },
      fetcher: net.opts,
    });
    expect(report.finished).toBe(true);
    const ok = report.results.filter((x) => x.result.status === 'ok').map((x) => `${x.target.ref_code} ${x.target.market_code} ${x.result.amountMinor}`);
    expect(ok.sort()).toEqual(['AB0138211B1A1 FR 985000', 'CRWSSA0029 CH 700000', 'CRWSSA0029 US 840000']);
    // Pages not served by the fixture network come back 404 → 'unavailable', not guessed.
    expect(report.results.filter((x) => x.result.status === 'unavailable').length).toBe(report.results.length - 3);
    // robots.txt once per domain, before any page on it.
    expect(net.calls.filter((c) => c.endsWith('robots.txt')).sort()).toEqual([
      'https://www.breitling.com/robots.txt', 'https://www.cartier.com/robots.txt',
    ]);
    const latest = await getLatestPrices(t.d1, { okOnly: true });
    expect(latest).toHaveLength(3);
    const ch = latest.find((s) => s.market_code === 'CH')!;
    expect(ch).toMatchObject({ currency: 'CHF', source: 'brand:www.cartier.com', method: 'fetch', tax_label: 'incl. VAT' });
    expect(ch.evidence_key).toBe(`runs/${report.runId}/cartier/crwssa0029/CH.html`);
    const ev = r2.objects.get(ch.evidence_key!)!;
    expect(ev.body).toContain('CHF 7,000');
    expect(ev.body).toContain('tick-ticker-prices/1.0');
    expect(ev.meta.sha256).toBe(ch.content_hash);
    const src = t.raw.prepare(`SELECT robots_ok, tax_label FROM price_sources WHERE source = 'brand:www.cartier.com' AND market_code = 'CH'`).get();
    expect(src).toEqual({ robots_ok: 1, tax_label: 'incl. VAT' });
    expect(JSON.parse((await getCaptureRun(t.d1, report.runId))!.counts!)).toMatchObject({ ok: 3 });
  });

  it('flags a retailer price without a manual brand capture', async () => {
    const t = seededDb();
    const net = fixtureNet({ [URLS.buchererCH]: fixture('bucherer-126610LN-ch.html') });
    const report = await runCapture(t.d1, fakeR2().bucket, {
      trigger: 'manual',
      filter: { brandSlugs: ['rolex'], markets: ['CH'], referenceIds: refIds(t, ['126610LN']) },
      fetcher: net.opts,
    });
    expect(report.results[0]!.result).toMatchObject({ status: 'ok', amountMinor: 1_015_000 });
    expect(report.unconfirmedRetailer).toEqual(['rolex/126610ln CH (retailer:www.bucherer.com)']);
    const countable = t.raw.prepare(`SELECT COUNT(*) AS n FROM price_snapshots_countable`).get();
    expect(countable).toEqual({ n: 0 });
  });

  it('skips pages robots.txt disallows and records the robots result', async () => {
    const t = seededDb();
    const net = fixtureNet({}, 'User-agent: *\nDisallow: /\n');
    const report = await runCapture(t.d1, fakeR2().bucket, {
      trigger: 'manual',
      filter: { brandSlugs: ['cartier'], markets: ['CH'], limit: 2 },
      fetcher: net.opts,
    });
    expect(net.calls).toEqual(['https://www.cartier.com/robots.txt']);
    expect(report.results.every((x) => x.result.status === 'error' && x.result.fetchStatus === 'disallowed')).toBe(true);
  });

  it('cron runs resume across invocations until every page has a snapshot', async () => {
    const t = seededDb();
    const filter = { brandSlugs: ['cartier'], markets: ['CH' as const], referenceIds: refIds(t, ['CRWSSA0029', 'CRWGTA0011', 'CRWSTA0053']) };
    const now = () => new Date('2026-12-01T04:00:00Z');
    const first = await runCapture(t.d1, fakeR2().bucket, { trigger: 'cron', filter, now, fetcher: { ...fixtureNet({}).opts, maxRequests: 2 } });
    expect(first).toMatchObject({ resumed: false, finished: false, attempted: 2, remaining: 2 });
    const second = await runCapture(t.d1, fakeR2().bucket, { trigger: 'cron', filter, now, fetcher: { ...fixtureNet({}).opts, maxRequests: 10 } });
    expect(second).toMatchObject({ runId: first.runId, resumed: true, finished: true, remaining: 0 });
    const third = await runCapture(t.d1, fakeR2().bucket, { trigger: 'cron', filter, now, fetcher: fixtureNet({}).opts });
    expect(third).toMatchObject({ runId: first.runId, attempted: 0, requests: 0 });
    const next = await runCapture(t.d1, fakeR2().bucket, { trigger: 'cron', filter, now: () => new Date('2027-01-01T04:00:00Z'), fetcher: fixtureNet({}).opts });
    expect(next.runId).not.toBe(first.runId);
  });

  it('leaves brands without an adapter out of the run', async () => {
    const t = seededDb();
    // A page on a host no adapter reads (and no explicit adapter key) is left out.
    t.raw.exec(`UPDATE reference_price_urls SET url = replace(url, 'www.omegawatches.com', 'unknown.example.test'); UPDATE price_sources SET adapter_key = 'none' WHERE adapter_key IS NOT NULL`);
    const net = fixtureNet({});
    const report = await runCapture(t.d1, fakeR2().bucket, { trigger: 'manual', filter: { brandSlugs: ['omega'] }, fetcher: net.opts });
    expect(report).toMatchObject({ attempted: 0, remaining: 0 });
    expect(net.calls).toEqual([]);
  });
});

describe('validation report of a run', () => {
  it('is stored when the run finishes: coverage, and the second run shows the change', async () => {
    const t = seededDb();
    const filter = { brandSlugs: ['cartier'], markets: ['CH' as const], referenceIds: refIds(t, ['CRWSSA0029', 'CRWGTA0011']) };
    const first = await runCapture(t.d1, fakeR2().bucket, { trigger: 'manual', filter, fetcher: fixtureNet({ [URLS.cartierCH]: fixture('cartier-CRWSSA0029-ch.html') }).opts });
    const r1 = (await getRunReport(t.d1, first.runId))!;
    // CRWGTA0011 is not served by the fake network (404), so one of two cells is ok.
    expect(r1.coverage).toMatchObject({ cells: 2, ok: 1, share: 0.5, by_status: { ok: 1, unavailable: 1 } });
    expect(r1.changes).toEqual([]);
    // The same page again with the price raised 20%: a change, an outlier, a held-back snapshot.
    const raised = fixture('cartier-CRWSSA0029-ch.html').replaceAll('CHF 7,000', 'CHF 8,400').replace(/"price":\s*"[^"]*"/, '"price":"CHF 8,400"');
    const second = await runCapture(t.d1, fakeR2().bucket, { trigger: 'manual', filter, fetcher: fixtureNet({ [URLS.cartierCH]: raised }).opts });
    const r2 = (await getRunReport(t.d1, second.runId))!;
    expect(r2.changes).toHaveLength(1);
    expect(r2.changes[0]).toMatchObject({ reference: 'cartier/crwssa0029', previous_minor: 700_000, current_minor: 840_000, change_pct: 20, flagged: true });
    expect(r2.outliers.map((o) => o.kind)).toEqual(['change_over_15']);
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM price_snapshots_countable WHERE run_id = ?`).get(second.runId)).toEqual({ n: 1 }); // the unavailable cell; the 20% one is held back
  });

  it('a page in the wrong currency is an outlier, not a price', async () => {
    const t = seededDb();
    const filter = { brandSlugs: ['cartier'], markets: ['CH' as const], referenceIds: refIds(t, ['CRWSSA0029']) };
    // The CH URL served the French page (EUR).
    const report = await runCapture(t.d1, fakeR2().bucket, { trigger: 'manual', filter, fetcher: fixtureNet({ [URLS.cartierCH]: fixture('cartier-CRWSSA0029-fr.html') }).opts });
    expect(report.results[0]!.result).toMatchObject({ status: 'error', amountMinor: null });
    const r = (await getRunReport(t.d1, report.runId))!;
    expect(r.coverage.ok).toBe(0);
    expect(r.outliers).toMatchObject([{ kind: 'currency_mismatch', detail: expect.stringMatching(/currency EUR/) }]);
  });
});

function refIds(t: ReturnType<typeof seededDb>, codes: string[]): number[] {
  return codes.map((c) => (t.raw.prepare(`SELECT id FROM watch_references WHERE ref_code = ?`).get(c) as { id: number }).id);
}

describe('Workers Free plan: one domain per cron invocation', () => {
  it('pickHosts rotates a window over the sorted domains', () => {
    const hosts = ['www.oris.ch', 'www.cartier.com', 'www.breitling.com'];
    expect(pickHosts(hosts)).toEqual(['www.breitling.com', 'www.cartier.com', 'www.oris.ch']);
    expect(pickHosts(hosts, 1, 0)).toEqual(['www.breitling.com']);
    expect(pickHosts(hosts, 1, 1)).toEqual(['www.cartier.com']);
    expect(pickHosts(hosts, 1, 5)).toEqual(['www.oris.ch']);
    expect(pickHosts(hosts, 2, 2)).toEqual(['www.oris.ch', 'www.breitling.com']);
    expect(pickHosts(hosts, 5, 1)).toHaveLength(3);
  });

  it('with maxHosts 1 an invocation touches one domain, and the run resumes on the next', async () => {
    const t = seededDb();
    const filter = { brandSlugs: ['cartier', 'breitling'], referenceIds: refIds(t, ['CRWSSA0029', 'AB0138211B1A1']), markets: ['CH' as const] };
    const now = () => new Date('2026-12-01T04:00:00Z');
    const pages = { [URLS.cartierCH]: fixture('cartier-CRWSSA0029-ch.html') };
    const net1 = fixtureNet(pages);
    const first = await runCapture(t.d1, fakeR2().bucket, { trigger: 'cron', filter, now, maxHosts: 1, hostOffset: 1, fetcher: net1.opts });
    expect(new Set(net1.calls.map((c) => new URL(c).host))).toEqual(new Set(['www.cartier.com']));
    expect(first).toMatchObject({ finished: false, attempted: 1, remaining: 1 });
    const net2 = fixtureNet(pages);
    const second = await runCapture(t.d1, fakeR2().bucket, { trigger: 'cron', filter, now, maxHosts: 1, hostOffset: 2, fetcher: net2.opts });
    expect(new Set(net2.calls.map((c) => new URL(c).host))).toEqual(new Set(['www.breitling.com']));
    expect(second).toMatchObject({ runId: first.runId, finished: true, remaining: 0 });
  });
});

describe('a run survives temporary trouble', () => {
  const now = () => new Date('2026-12-29T04:00:00Z');
  const setup = () => {
    const t = seededDb();
    return { t, filter: { brandSlugs: ['cartier'], markets: ['CH' as const], referenceIds: refIds(t, ['CRWSSA0029', 'CRWGTA0011']) } };
  };

  it('robots.txt failing leaves the pages for a later firing, logged once', async () => {
    const { t, filter } = setup();
    const good = fixtureNet({ [URLS.cartierCH]: fixture('cartier-CRWSSA0029-ch.html') });
    const down = { ...good.opts, fetch: (async () => new Response('', { status: 503 })) as typeof fetch };
    const first = await runCapture(t.d1, fakeR2().bucket, { trigger: 'cron', filter, now, fetcher: down });
    expect(first).toMatchObject({ finished: false, attempted: 1, remaining: 2, requests: 1, counts: {} });
    await runCapture(t.d1, fakeR2().bucket, { trigger: 'cron', filter, now, fetcher: down });
    expect(JSON.parse((await getCaptureRun(t.d1, first.runId))!.errors!)).toHaveLength(1);
    const later = await runCapture(t.d1, fakeR2().bucket, { trigger: 'cron', filter, now, fetcher: good.opts });
    expect(later).toMatchObject({ runId: first.runId, finished: true, counts: { ok: 1, unavailable: 1 } });
  });

  it('a cron run whose report fails stays open and stores it on the next firing', async () => {
    const { t, filter } = setup();
    const net = fixtureNet({ [URLS.cartierCH]: fixture('cartier-CRWSSA0029-ch.html') });
    const broken = { ...t.d1, batch: async () => { throw new Error('D1 unavailable'); } } as unknown as D1Database;
    await expect(runCapture(broken, fakeR2().bucket, { trigger: 'cron', filter, now, fetcher: net.opts })).rejects.toThrow('D1 unavailable');
    const run = t.raw.prepare(`SELECT id, finished_at FROM capture_runs`).get() as { id: number; finished_at: string | null };
    expect(run.finished_at).toBeNull();
    const again = await runCapture(t.d1, fakeR2().bucket, { trigger: 'cron', filter, now, fetcher: net.opts });
    expect(again).toMatchObject({ runId: run.id, finished: true, attempted: 0, requests: 0 });
    expect((await getRunReport(t.d1, run.id))!.coverage).toMatchObject({ cells: 2, ok: 1 });
  });

  it('scheduled runs leave Omega out; a manual run still tries it', async () => {
    const t = seededDb();
    const filter = { brandSlugs: ['omega'], limit: 1 };
    const net = fixtureNet({});
    expect(await runCapture(t.d1, fakeR2().bucket, { trigger: 'cron', filter, now, fetcher: net.opts })).toMatchObject({ attempted: 0, finished: true });
    expect(net.calls).toEqual([]);
    expect(await runCapture(t.d1, fakeR2().bucket, { trigger: 'manual', filter, fetcher: net.opts })).toMatchObject({ attempted: 1 });
  });
});
