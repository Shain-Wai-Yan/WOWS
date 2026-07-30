/**
 * The point of these: instrumentation that silently under-reports is worse than
 * none, because it makes a regression look like a win. So each test checks the
 * collector can actually distinguish the states it claims to.
 */
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { chartMetrics, parseUpstreamMs, readCacheOutcome } from '../lib/chart-metrics.ts';

describe('readCacheOutcome', () => {
  const headers = (h: Record<string, string>) => (n: string) => h[n] ?? h[n.toLowerCase()] ?? null;

  test('the CDN header wins over the route header', () => {
    // The regression this exists for: Vercel replays a cached response with its
    // ORIGINAL headers, so an edge hit still carries `X-Cache: MISS` from
    // whenever it was first fetched. Trusting that reports a ~0% hit rate in
    // production while the CDN serves everything — a working change made to
    // look like a failure.
    assert.equal(readCacheOutcome(headers({ 'x-vercel-cache': 'HIT', 'X-Cache': 'MISS' })), 'HIT');
  });

  test('treats STALE and REVALIDATED as hits', () => {
    // Both were answered from the edge without waiting on the route, which is
    // the thing being measured.
    assert.equal(readCacheOutcome(headers({ 'x-vercel-cache': 'STALE' })), 'HIT');
    assert.equal(readCacheOutcome(headers({ 'x-vercel-cache': 'REVALIDATED' })), 'HIT');
  });

  test('a CDN miss is a miss even if the route cached it', () => {
    assert.equal(readCacheOutcome(headers({ 'x-vercel-cache': 'MISS', 'X-Cache': 'HIT' })), 'MISS');
  });

  test('falls back to the route header in local dev, where there is no CDN', () => {
    assert.equal(readCacheOutcome(headers({ 'X-Cache': 'HIT' })), 'HIT');
    assert.equal(readCacheOutcome(headers({ 'X-Cache': 'MISS' })), 'MISS');
  });

  test('reports unknown rather than guessing when neither header is present', () => {
    assert.equal(readCacheOutcome(headers({})), 'unknown');
  });
});

describe('parseUpstreamMs', () => {
  test('reads dur off the upstream metric', () => {
    assert.equal(parseUpstreamMs('upstream;dur=412, cache;desc="MISS"'), 412);
  });

  test('reads it when it is not the first metric', () => {
    assert.equal(parseUpstreamMs('cdn;dur=3, upstream;dur=87, bars;desc="2515"'), 87);
  });

  test('accepts fractional durations and surrounding whitespace', () => {
    assert.equal(parseUpstreamMs('  upstream ; dur = 12.5 '), 12.5);
  });

  test('a cache hit reports zero, which must not be confused with absent', () => {
    assert.equal(parseUpstreamMs('upstream;dur=0, cache;desc="HIT"'), 0);
  });

  test('returns null when the header is missing or has no upstream metric', () => {
    assert.equal(parseUpstreamMs(null), null);
    assert.equal(parseUpstreamMs(''), null);
    assert.equal(parseUpstreamMs('cache;desc="HIT"'), null);
  });

  test('does not match a metric that merely ends in "upstream"', () => {
    assert.equal(parseUpstreamMs('total_upstream;dur=99'), null);
  });
});

describe('chartMetrics', () => {
  beforeEach(() => {
    chartMetrics.reset();
    chartMetrics.enable();
  });

  test('counts requests and separates hits from misses', () => {
    chartMetrics.recordHistory({ ms: 10, cache: 'HIT' });
    chartMetrics.recordHistory({ ms: 20, cache: 'MISS' });
    chartMetrics.recordHistory({ ms: 30, cache: 'MISS' });

    const s = chartMetrics.summary().history;
    assert.equal(s.requests, 3);
    assert.equal(s.cacheHits, 1);
    assert.equal(s.cacheMisses, 2);
    assert.equal(s.hitRate, 0.333);
  });

  test('hitRate is null rather than 0 when nothing has been recorded', () => {
    // 0 would read as "everything missed", which is a different claim.
    assert.equal(chartMetrics.summary().history.hitRate, null);
  });

  test('tallies bars fetched and round-trip percentiles', () => {
    for (const ms of [100, 200, 300, 400, 500]) {
      chartMetrics.recordHistory({ ms, cache: 'MISS', bars: 10 });
    }
    const s = chartMetrics.summary().history;
    assert.equal(s.barsFetched, 50);
    assert.equal(s.roundTripMs?.n, 5);
    assert.equal(s.roundTripMs?.p50, 300);
    assert.equal(s.roundTripMs?.p95, 500);
    assert.equal(s.roundTripMs?.min, 100);
    assert.equal(s.roundTripMs?.max, 500);
  });

  test('upstream time comes from the Server-Timing header', () => {
    chartMetrics.recordHistory({ ms: 500, cache: 'MISS', serverTiming: 'upstream;dur=420' });
    assert.equal(chartMetrics.summary().history.upstreamMs?.p50, 420);
  });

  test('a request with no Server-Timing contributes no upstream sample', () => {
    // A CDN hit never reaches the route, so there is no upstream number to report
    // — averaging in a 0 there would understate real provider latency.
    chartMetrics.recordHistory({ ms: 12, cache: 'HIT' });
    const s = chartMetrics.summary().history;
    assert.equal(s.requests, 1);
    assert.equal(s.upstreamMs, null);
  });

  test('errors count as requests so hitRate cannot be flattered by failures', () => {
    chartMetrics.recordHistoryError();
    const s = chartMetrics.summary().history;
    assert.equal(s.requests, 1);
    assert.equal(s.errors, 1);
  });

  test('milestones latch on the first call', () => {
    chartMetrics.markFirstBars();
    const first = chartMetrics.summary().chart.firstBarsMs;
    chartMetrics.markFirstBars();
    assert.equal(chartMetrics.summary().chart.firstBarsMs, first);
    assert.ok(typeof first === 'number');
  });

  test('series memory is reported from the bar count', () => {
    chartMetrics.setSeries(3, 1000);
    const s = chartMetrics.summary().series;
    assert.equal(s.entries, 3);
    assert.equal(s.bars, 1000);
    assert.equal(s.approxBytes, 48_000);
  });

  test('reset clears every counter', () => {
    chartMetrics.recordHistory({ ms: 10, cache: 'HIT', bars: 5 });
    chartMetrics.setSeries(2, 100);
    chartMetrics.markChartReady();
    chartMetrics.reset();

    const s = chartMetrics.summary();
    assert.equal(s.history.requests, 0);
    assert.equal(s.history.barsFetched, 0);
    assert.equal(s.history.roundTripMs, null);
    assert.equal(s.series.bars, 0);
    assert.equal(s.chart.readyMs, null);
  });

  test('sample arrays stay bounded over a long session', () => {
    for (let i = 0; i < 800; i++) chartMetrics.recordHistory({ ms: i, cache: 'MISS' });
    const s = chartMetrics.summary().history;
    assert.equal(s.requests, 800, 'the counter still sees every request');
    assert.equal(s.roundTripMs?.n, 500, 'but retained samples are capped');
    assert.equal(s.roundTripMs?.max, 799, 'and the cap drops the oldest, not the newest');
  });
});
