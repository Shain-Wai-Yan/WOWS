/**
 * Realtime-path tests for the UDF datafeed, against a stubbed backend.
 *
 * Run with `npm test`. Node strips the TypeScript natively, so `lib/udf-datafeed.ts`
 * is imported directly and there is no build step or test framework to install.
 *
 * The behaviour under test is the part that is hardest to check in a browser: what
 * `subscribeBars` emits as bars close. An earlier version of the datafeed re-emitted
 * only the newest bar on every poll, so a closing bar's final ticks were dropped —
 * at a 60s poll interval, up to 59 seconds of every closing candle.
 */
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { UDFDatafeed } from '../lib/udf-datafeed.ts';
import { chartMetrics } from '../lib/chart-metrics.ts';

const MIN_MS = 60_000;

interface StubBar { t: number; o: number; h: number; l: number; c: number; v: number }

/** A bar at minute `n` of the fake timeline, flat at `close`. */
const bar = (minute: number, close: number): StubBar =>
  ({ t: minute * 60, o: close, h: close, l: close, c: close, v: 1 });

const symbolInfo = { ticker: 'BTCUSDT', name: 'BTCUSDT' };

/** Let pending promise callbacks run. */
const flush = () => new Promise((r) => setImmediate(r));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ── Backend stub ───────────────────────────────────────────────────────────

let serverBars: StubBar[] = [];
let fetchCount = 0;
let fetchDelay = 0;
let failNextFetch = false;
let responseHeaders: Record<string, string> = {};
/** Counts header reads, so the "do no work when disabled" guard is observable. */
let headerReads = 0;

const realFetch = globalThis.fetch;
const realDocument = (globalThis as Record<string, unknown>).document;

function installStubs() {
  serverBars = [];
  fetchCount = 0;
  fetchDelay = 0;
  failNextFetch = false;
  responseHeaders = {};
  headerReads = 0;

  (globalThis as Record<string, unknown>).document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
  };

  globalThis.fetch = ((): Promise<unknown> => {
    fetchCount++;
    if (failNextFetch) {
      failNextFetch = false;
      return Promise.reject(new Error('network'));
    }
    const body = {
      s: 'ok',
      t: serverBars.map((b) => b.t), o: serverBars.map((b) => b.o),
      h: serverBars.map((b) => b.h), l: serverBars.map((b) => b.l),
      c: serverBars.map((b) => b.c), v: serverBars.map((b) => b.v),
    };
    const res = {
      json: () => Promise.resolve(body),
      text: () => Promise.resolve(JSON.stringify(body)),
      // A real Response always carries these; the datafeed reads X-Cache and
      // Server-Timing off them when metrics are enabled.
      headers: {
        get: (name: string) => { headerReads++; return responseHeaders[name] ?? null; },
      },
    };
    return fetchDelay ? wait(fetchDelay).then(() => res) : Promise.resolve(res);
  }) as unknown as typeof fetch;
}

function restoreStubs() {
  globalThis.fetch = realFetch;
  if (realDocument === undefined) delete (globalThis as Record<string, unknown>).document;
  else (globalThis as Record<string, unknown>).document = realDocument;
}

/**
 * The private surface these tests drive directly, so a poll can be triggered
 * without waiting on the 60s timer. Reaching past `private` is deliberate here —
 * the scheduling behaviour is the thing under test.
 */
interface DatafeedInternals {
  pollSubscription(uid: string, throttled?: boolean): void;
  lookbackSeconds(resolution: string): number;
}
const internals = (df: UDFDatafeed): DatafeedInternals => df as unknown as DatafeedInternals;

const poll = (df: UDFDatafeed, uid: string, throttled = false) =>
  internals(df).pollSubscription(uid, throttled);

/** A datafeed with one subscription, collecting everything the chart would receive. */
function subscribed(resolution = '1') {
  const df = new UDFDatafeed('/api/tradingview');
  const emitted: { time: number; close: number }[] = [];
  const resets: number[] = [];
  df.subscribeBars(symbolInfo, resolution, (b) => emitted.push(b), 'uid-1', () => resets.push(Date.now()));
  return { df, emitted, resets };
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('UDFDatafeed realtime bars', () => {
  beforeEach(installStubs);
  afterEach(restoreStubs);

  test('flushes the closing bar before the new one', async () => {
    const { df, emitted } = subscribed();

    serverBars = [bar(1000, 10), bar(1001, 11)];
    poll(df, 'uid-1');
    await flush();
    const seeded = emitted.length;

    // Bar 1001 closes at 11.5 (not the 11 last seen) and 1002 opens.
    serverBars = [bar(1000, 10), bar(1001, 11.5), bar(1002, 12)];
    poll(df, 'uid-1');
    await flush();

    const run = emitted.slice(seeded);
    assert.equal(run.length, 2, 'should emit the closing bar then the new bar');
    assert.equal(run[0].time, 1001 * MIN_MS);
    assert.equal(run[0].close, 11.5, 'closing bar must carry its final value, not the stale one');
    assert.equal(run[1].time, 1002 * MIN_MS);
    df.destroy();
  });

  test('a still-forming bar produces one update per poll', async () => {
    const { df, emitted } = subscribed();
    serverBars = [bar(1000, 10), bar(1001, 11)];
    poll(df, 'uid-1');
    await flush();
    serverBars = [bar(1000, 10), bar(1001, 11.2)];
    poll(df, 'uid-1');
    await flush();

    assert.equal(emitted.length, 2);
    assert.equal(emitted[1].close, 11.2);
    assert.equal(emitted[1].time, emitted[0].time, 'same bar, so same timestamp');
    df.destroy();
  });

  test('ignores a stale response so the series never rewinds', async () => {
    const { df, emitted } = subscribed();
    serverBars = [bar(1000, 10), bar(1005, 15)];
    poll(df, 'uid-1');
    await flush();
    const before = emitted.length;

    serverBars = [bar(999, 9), bar(1000, 10)]; // an older window landing late
    poll(df, 'uid-1');
    await flush();

    assert.equal(emitted.length, before, 'older response must be dropped');
    df.destroy();
  });

  test('flushes every bar closed during a gap, in ascending order', async () => {
    const { df, emitted } = subscribed();
    serverBars = [bar(1000, 10)];
    poll(df, 'uid-1');
    await flush();
    const before = emitted.length;

    // Three bars closed while we were not polling.
    serverBars = [bar(1000, 10.5), bar(1001, 11), bar(1002, 12), bar(1003, 13)];
    poll(df, 'uid-1');
    await flush();

    const run = emitted.slice(before);
    assert.equal(run.length, 4);
    for (let i = 1; i < run.length; i++) {
      assert.ok(run[i].time > run[i - 1].time, 'flushed run must be strictly ascending');
    }
    df.destroy();
  });

  test('asks the library to reset when the window is no longer contiguous', async () => {
    const { df, emitted, resets } = subscribed();
    serverBars = [bar(1000, 10)];
    poll(df, 'uid-1');
    await flush();

    // Window has moved far past the last reported bar — bars are missing between.
    serverBars = [bar(5000, 50), bar(5001, 51)];
    poll(df, 'uid-1');
    await flush();

    assert.equal(resets.length, 1, 'should request a cache reset rather than emit a hole');
    assert.equal(emitted.length, 1, 'and should not emit the discontinuous bars');
    df.destroy();
  });
});

describe('UDFDatafeed history paging', () => {
  beforeEach(installStubs);
  afterEach(restoreStubs);

  const getBars = (df: UDFDatafeed, body: unknown) => {
    globalThis.fetch = (() => Promise.resolve({
      json: () => Promise.resolve(body),
      text: () => Promise.resolve(JSON.stringify(body)),
      headers: new Headers(),
    })) as unknown as typeof fetch;
    return new Promise<{ bars: number; meta: Record<string, unknown> | null; error?: string }>((resolve) => {
      df.getBars(symbolInfo, 'D', { from: 1, to: 2, firstDataRequest: false },
        (bars, meta) => resolve({ bars: bars.length, meta }),
        (error) => resolve({ bars: -1, meta: null, error }));
    });
  };

  test('forwards nextTime so the library can jump over an empty range', async () => {
    // A window holding no trading days — a weekend, a holiday — is not the end of
    // history. Without nextTime the library treats it as one and permanently stops
    // paging, which makes the chart un-scrollable past that point.
    const df = new UDFDatafeed('/api');
    const r = await getBars(df, { s: 'no_data', nextTime: 1747353600 });
    assert.equal(r.bars, 0);
    assert.equal(r.meta?.noData, true);
    assert.equal(r.meta?.nextTime, 1747353600000, 'the library receives nextTime in milliseconds');
    df.destroy();
  });

  test('omits nextTime at the genuine start of history', async () => {
    const df = new UDFDatafeed('/api');
    const r = await getBars(df, { s: 'no_data' });
    assert.equal(r.meta?.noData, true);
    assert.equal(r.meta?.nextTime, undefined, 'absent nextTime is how the library learns to stop');
    df.destroy();
  });

  test('routes a server error to onErrorCallback, not to noData', async () => {
    // Reporting an error as noData makes the library mark end-of-data and stop
    // paging that range for good, turning a transient failure into a permanent one.
    const df = new UDFDatafeed('/api');
    const r = await getBars(df, { s: 'error', errmsg: 'Invalid parameters' });
    assert.equal(r.bars, -1, 'should have taken the error path');
    assert.equal(r.error, 'Invalid parameters');
    df.destroy();
  });
});

describe('UDFDatafeed series cache', () => {
  beforeEach(installStubs);
  afterEach(restoreStubs);

  /** Captured request URLs, so canonical-window behaviour is checkable. */
  let urls: string[] = [];

  /** A backend holding `count` daily bars ending today. */
  function dailyBackend(count: number) {
    urls = [];
    const day = 86_400;
    const end = Math.floor(Date.now() / 1000 / day) * day;
    const times: number[] = [];
    for (let i = count - 1; i >= 0; i--) times.push(end - i * day);

    globalThis.fetch = ((url: string) => {
      urls.push(url);
      fetchCount++;
      const u = new URL(url, 'http://x');
      const from = Number(u.searchParams.get('from'));
      const to = Number(u.searchParams.get('to'));
      const inRange = times.filter((t) => t >= from && t <= to);
      const body = inRange.length === 0
        ? { s: 'no_data' }
        : {
            s: 'ok', t: inRange,
            o: inRange.map(() => 10), h: inRange.map(() => 11),
            l: inRange.map(() => 9), c: inRange.map(() => 10.5),
            v: inRange.map(() => 100),
          };
      return Promise.resolve({
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(JSON.stringify(body)),
        headers: new Headers(),
      });
    }) as unknown as typeof fetch;
    return { times, end, day };
  }

  interface Emitted { time: number; close: number }

  const page = (df: UDFDatafeed, params: Record<string, unknown>, resolution = 'D') =>
    new Promise<{ bars: Emitted[]; meta: Record<string, unknown> | null; error?: string }>((resolve) => {
      df.getBars(symbolInfo, resolution, params,
        (bars, meta) => resolve({ bars, meta }),
        (error) => resolve({ bars: [], meta: null, error }));
    });

  test('pages backwards progressively, in growing chunks', async () => {
    // The contract changed deliberately. This used to over-fetch the provider's
    // entire retention on the first request so every later page was a memory
    // read — one request, sixty years of daily bars. Across eight panes that is
    // ~120,000 bar objects allocated before anything is on screen, and the
    // eager window doubled as a hard wall on how far back anyone could scroll.
    //
    // Now the first load is a *view* and older bars are paged in. What must
    // stay true is that paging is cheap: chunks double as the user scrolls, so
    // eight screenfuls cost a handful of requests, not eight.
    const { end, day } = dailyBackend(2000);
    const df = new UDFDatafeed('/api');

    await page(df, { from: end - 200 * day, to: end, countBack: 200, firstDataRequest: true });
    assert.equal(fetchCount, 1, 'the initial view is one request');

    for (let i = 1; i <= 8; i++) {
      const r = await page(df, {
        from: end - (200 * (i + 1)) * day, to: end - 200 * i * day,
        countBack: 200, firstDataRequest: false,
      });
      assert.ok(r.bars.length > 0, `page ${i} must return bars`);
    }

    assert.ok(fetchCount <= 4,
      `eight scroll-back pages should cost a handful of requests, took ${fetchCount}`);
    assert.ok(fetchCount > 1, 'and paging must actually reach the network, or nothing was paged');
    df.destroy();
  });

  test('stops paging once the provider has nothing older', async () => {
    // Without a terminating answer the library pages forever on empty results.
    const { end, day } = dailyBackend(300);
    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 100 * day, to: end, countBack: 100, firstDataRequest: true });

    let last: Awaited<ReturnType<typeof page>> | null = null;
    for (let i = 1; i <= 12; i++) {
      last = await page(df, {
        from: end - (100 * (i + 1)) * day, to: end - 100 * i * day,
        countBack: 100, firstDataRequest: false,
      });
    }
    assert.equal(last?.bars.length, 0, 'past the start of history there are no bars');
    assert.equal(last?.meta?.noData, true, 'and the library must be told to stop');
    df.destroy();
  });

  test('a symbol that listed recently walls at its first bar, not before it', async () => {
    // The everyday version of the case above: a grid scrolled back five years
    // holding a symbol that listed two years ago. Paging has to stop at the
    // listing, cleanly, without a `nextTime` inviting the library to keep
    // walking backwards through a company that did not exist.
    const { end, day } = dailyBackend(500);
    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 100 * day, to: end, countBack: 100, firstDataRequest: true });

    const before = await page(df, {
      from: end - 2000 * day, to: end - 1500 * day, countBack: 100, firstDataRequest: false,
    });
    assert.equal(before.bars.length, 0);
    assert.equal(before.meta?.noData, true);
    assert.equal(before.meta?.nextTime, undefined,
      'nextTime before the first bar sends the library looking for data that cannot exist');
    assert.equal(before.error, undefined, 'a short history is not an error');
    df.destroy();
  });

  test('equivalent daily openings reuse a URL without changing the requested slice', async () => {
    const { end, day } = dailyBackend(1000);
    const backend = globalThis.fetch;
    const historyUrls: string[] = [];
    globalThis.fetch = (url, init) => {
      historyUrls.push(String(url));
      return backend(url, init);
    };
    const first = new UDFDatafeed('/api');
    const second = new UDFDatafeed('/api');
    const to = end - 15 * day + 3600;
    const from = to - 5 * day;
    try {
      const [a, b] = await Promise.all([
        page(first, { from, to, firstDataRequest: true }, 'D'),
        page(second, { from: from + 1800, to: to + 1800, firstDataRequest: true }, '1D'),
      ]);
      assert.equal(historyUrls.length, 2);
      assert.equal(historyUrls[0], historyUrls[1]);
      assert.equal(a.bars.length, 5);
      assert.deepEqual(a.bars, b.bars);
    } finally {
      first.destroy();
      second.destroy();
    }
  });

  test('a failed page does not become the start of history', async () => {
    // `{s:'error'}` and `{s:'no_data'}` arrive in the same shape and could not
    // mean more different things. Treating a failure as the end of history
    // marks the series complete *in the cache*, where it outlives the bad
    // response — one dropped request used to leave a symbol permanently short
    // of data for the rest of the session, with no way back but a reload.
    const { end, day } = dailyBackend(3000);
    const backend = globalThis.fetch;
    let failNext = false;
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      if (!failNext) return (backend as typeof fetch)(url as string, init);
      failNext = false;
      const body = { s: 'error', errmsg: 'upstream unavailable' };
      return Promise.resolve({
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(JSON.stringify(body)),
        headers: new Headers(),
      });
    }) as unknown as typeof fetch;

    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 200 * day, to: end, countBack: 200, firstDataRequest: true });

    // Well past the initial two-year view, so this has to reach the network.
    const deep = { from: end - 1200 * day, to: end - 1000 * day, countBack: 200, firstDataRequest: false };

    failNext = true;
    await page(df, deep);

    const recovered = await page(df, deep);
    assert.ok(recovered.bars.length > 0,
      'the failed page was cached as the start of history, so the retry never happened');
    df.destroy();
  });

  test('honours countBack even when the from window holds fewer bars', async () => {
    // The library documents countBack as the exact number of bars it needs
    // ending at `to`, and treats it as higher priority than `from`.
    const { end, day } = dailyBackend(2000);
    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 500 * day, to: end, countBack: 300, firstDataRequest: true });

    const r = await page(df, { from: end - day, to: end, countBack: 120, firstDataRequest: false });
    assert.equal(r.bars.length, 120, 'a two-day window must still yield countBack bars');
    df.destroy();
  });

  test('shares one failed older-page request between concurrent consumers without an automatic retry burst', async () => {
    const { end, day } = dailyBackend(3000);
    const backend = globalThis.fetch;
    const df = new UDFDatafeed('/api');
    try {
      await page(df, { from: end - 100 * day, to: end, countBack: 100, firstDataRequest: true });
      let failures = 0;
      globalThis.fetch = (async () => {
        failures++;
        await wait(10);
        return Response.json({ s: 'error', errmsg: 'temporary provider failure' });
      }) as typeof fetch;
      const deep = { from: end - 1200 * day, to: end - 1000 * day, countBack: 100, firstDataRequest: false };
      const results = await Promise.all([page(df, deep), page(df, deep), page(df, deep)]);
      assert.equal(failures, 1);
      assert.ok(results.every((result) => result.error === 'temporary provider failure'));
      globalThis.fetch = backend;
      assert.ok((await page(df, deep)).bars.length > 0, 'a later explicit retry must still work');
    } finally { df.destroy(); }
  });

  test('an empty older window preserves nextTime and can load history beyond the gap', async () => {
    const { end, day } = dailyBackend(4000);
    const backend = globalThis.fetch;
    const df = new UDFDatafeed('/api');
    try {
      await page(df, { from: end - 100 * day, to: end, firstDataRequest: true });
      const nextTime = end - 2000 * day;
      globalThis.fetch = (async () => Response.json({ s: 'no_data', nextTime })) as typeof fetch;
      const gap = { from: end - 1200 * day, to: end - 1000 * day, countBack: 0, firstDataRequest: false };
      assert.equal((await page(df, gap)).meta?.nextTime, nextTime * 1000);
      assert.equal((await page(df, gap)).meta?.nextTime, nextTime * 1000, 'the cached gap must preserve the jump');
      globalThis.fetch = backend;
      const earlier = await page(df, { from: nextTime - 100 * day, to: nextTime, countBack: 100, firstDataRequest: false });
      assert.ok(earlier.bars.length > 0, 'the gap must not become permanent end-of-history');
    } finally { df.destroy(); }
  });

  test('concurrent older-page requests share a single fetch and each receive nextTime in milliseconds', async () => {
    const { end, day } = dailyBackend(4000);
    const df = new UDFDatafeed('/api');
    try {
      await page(df, { from: end - 100 * day, to: end, firstDataRequest: true });
      const nextTime = end - 2000 * day;
      let olderPageRequests = 0;
      let releasePage!: () => void;
      const pageReady = new Promise<void>((resolve) => { releasePage = resolve; });
      globalThis.fetch = (async () => {
        olderPageRequests++;
        await pageReady;
        return Response.json({ s: 'no_data', nextTime });
      }) as typeof fetch;

      const gap = { from: end - 1200 * day, to: end - 1000 * day, countBack: 0, firstDataRequest: false };
      const first = page(df, gap);
      const waiting = page(df, gap);
      releasePage();
      const results = await Promise.all([first, waiting]);

      assert.equal(olderPageRequests, 1);
      for (const result of results) {
        assert.deepEqual(result, { bars: [], meta: { noData: true, nextTime: nextTime * 1000 } });
      }
    } finally { df.destroy(); }
  });

  test('large hourly date jumps use bounded API pages until the requested period is reached', async () => {
    const hour = 3600; const day = 86400;
    const end = Math.floor(Date.now() / 1000 / hour) * hour;
    const times = Array.from({ length: 600 * 24 }, (_, index) => end - (600 * 24 - index) * hour);
    const spans: number[] = [];
    globalThis.fetch = (async (input: string) => {
      const url = new URL(input, 'http://localhost');
      const from = Number(url.searchParams.get('from')); const to = Number(url.searchParams.get('to'));
      spans.push(to - from);
      assert.ok(to - from <= 60 * day, 'the hourly history API limits each request to 60 days');
      const bars = times.filter((time) => time >= from && time < to);
      return Response.json(bars.length ? {
        s: 'ok', t: bars, o: bars.map(() => 1), h: bars.map(() => 1), l: bars.map(() => 1), c: bars.map(() => 1), v: bars.map(() => 1),
      } : { s: 'no_data' });
    }) as typeof fetch;
    const df = new UDFDatafeed('/api');
    try {
      await page(df, { from: end - 10 * day, to: end, firstDataRequest: true }, '60');
      const deep = await page(df, { from: end - 190 * day, to: end - 180 * day, countBack: 100, firstDataRequest: false }, '60');
      assert.ok(deep.bars.length > 0);
      assert.equal(deep.meta?.noData, false);
      assert.ok(spans.length >= 4, 'the date jump must continue across multiple bounded pages');
    } finally { df.destroy(); }
  });

  test('an empty window with older bars reports nextTime, not end-of-history', async () => {
    // A viewport parked on a weekend is empty but is not the start of history.
    // Getting this wrong client-side re-breaks scroll-back exactly as the server
    // bug did, and the server probe cannot save it.
    const { times, end, day } = dailyBackend(500);
    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 400 * day, to: end, countBack: 400, firstDataRequest: true });

    const gapStart = times[10] + 1;
    const r = await page(df, { from: gapStart, to: times[11] - 1, countBack: 0, firstDataRequest: false });
    assert.equal(r.bars.length, 0);
    assert.equal(r.meta?.noData, true);
    assert.equal(r.meta?.nextTime, times[10] * 1000,
      'cached bar times reach the library in milliseconds');
    df.destroy();
  });

  test('reports end-of-history once, with no nextTime, before the first bar', async () => {
    const { times } = dailyBackend(300);
    const df = new UDFDatafeed('/api');
    await page(df, { from: times[0], to: times[299], countBack: 300, firstDataRequest: true });

    const r = await page(df, { from: times[0] - 10 * 86_400, to: times[0] - 1, countBack: 0, firstDataRequest: false });
    assert.equal(r.meta?.noData, true);
    assert.equal(r.meta?.nextTime, undefined, 'absent nextTime is how the library learns to stop');
    df.destroy();
  });

  test('snaps request windows to a shared bucket', async () => {
    // Unsnapped, `to` comes from the viewport and is unique per user, so nothing
    // downstream can ever serve two viewers the same cached response.
    const { end, day } = dailyBackend(100);
    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 50 * day, to: end + 37, countBack: 50, firstDataRequest: true });

    const to = Number(new URL(urls[0], 'http://x').searchParams.get('to'));
    assert.equal(to % 60, 0, 'to must land on a 60s boundary');
    df.destroy();
  });

  test('loads a bounded initial window on a daily chart, not the whole listing', async () => {
    // Was multi-decade. A first view is now roughly two years: generous enough
    // that ordinary panning stays in memory, ~30x lighter than pulling every
    // bar a symbol ever printed, and no longer a ceiling on scrolling back.
    const { end, day } = dailyBackend(100);
    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 30 * day, to: end, countBack: 30, firstDataRequest: true });

    const u = new URL(urls[0], 'http://x');
    const span = Number(u.searchParams.get('to')) - Number(u.searchParams.get('from'));
    const years = span / (365 * day);
    assert.ok(years > 1 && years < 4, `expected a ~2y initial window, got ${years.toFixed(1)}y`);
    df.destroy();
  });

  test('never asks for a negative timestamp', async () => {
    // 60 years back from today lands in the 1960s. A negative `from` would travel
    // through the cache key and out to the provider as a negative Unix timestamp.
    const { end, day } = dailyBackend(100);
    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 30 * day, to: end, countBack: 30, firstDataRequest: true });

    const from = Number(new URL(urls[0], 'http://x').searchParams.get('from'));
    assert.ok(from >= 0, `from must not be negative, got ${from}`);
    df.destroy();
  });

  test('refetches on a first-data request once the series has gone stale', async () => {
    const { end, day } = dailyBackend(100);
    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 50 * day, to: end, countBack: 50, firstDataRequest: true });
    assert.equal(fetchCount, 1);

    // Within the TTL the right-hand edge is still fresh enough to reuse.
    await page(df, { from: end - 50 * day, to: end, countBack: 50, firstDataRequest: true });
    assert.equal(fetchCount, 1, 'a repeat first-data request inside the TTL is free');

    const series = (df as unknown as { seriesCache: Map<string, { fetchedAt: number }> }).seriesCache;
    for (const entry of series.values()) entry.fetchedAt -= 120_000;

    await page(df, { from: end - 50 * day, to: end, countBack: 50, firstDataRequest: true });
    assert.equal(fetchCount, 2, 'past the TTL it must go back for the forming bar');
    df.destroy();
  });

  test('extends intraday series backwards a chunk at a time', async () => {
    // Daily and up arrive complete in one request. Intraday windows are the
    // provider's retention limit, so older bars may still exist upstream.
    const min = 60;
    const end = Math.floor(Date.now() / 1000 / min) * min;
    const times: number[] = [];
    for (let i = 20_000; i >= 0; i--) times.push(end - i * min);
    fetchCount = 0;
    globalThis.fetch = ((url: string) => {
      fetchCount++;
      const u = new URL(url, 'http://x');
      const from = Number(u.searchParams.get('from')), to = Number(u.searchParams.get('to'));
      const inRange = times.filter((t) => t >= from && t <= to);
      const body = inRange.length === 0 ? { s: 'no_data' } : {
        s: 'ok', t: inRange,
        o: inRange.map(() => 10), h: inRange.map(() => 11),
        l: inRange.map(() => 9), c: inRange.map(() => 10.5), v: inRange.map(() => 1),
      };
      return Promise.resolve({
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(JSON.stringify(body)),
        headers: new Headers(),
      });
    }) as unknown as typeof fetch;

    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 300 * min, to: end, countBack: 300, firstDataRequest: true }, '1');
    assert.equal(fetchCount, 1);

    // Past the 7-day over-fetch window, so a second chunk is required.
    const r = await page(df, {
      from: end - 12 * 1440 * min, to: end - 8 * 1440 * min, countBack: 200, firstDataRequest: false,
    }, '1');
    assert.equal(fetchCount, 2, 'intraday must fetch another chunk rather than claim end-of-history');
    assert.ok(r.bars.length > 0, 'and deliver the older bars');
    df.destroy();
  });

  test('a one-day stock view follows the last session past an empty weekend window', async () => {
    const day = 86400;
    const monday = Date.UTC(2026, 9, 26, 2, 30) / 1000;
    const fridayClose = Date.UTC(2026, 9, 23, 20) / 1000;
    const times = Array.from({ length: 390 }, (_, i) => fridayClose - (390 - i) * 60);
    const urls: URL[] = [];
    const realNow = Date.now;
    Date.now = () => monday * 1000;
    globalThis.fetch = (async (input: string) => {
      const url = new URL(input, 'http://localhost'); urls.push(url);
      const from = Number(url.searchParams.get('from')); const to = Number(url.searchParams.get('to'));
      const inRange = times.filter((time) => time >= from && time < to);
      return Response.json(inRange.length ? {
        s: 'ok', t: inRange, coveredFrom: inRange[0],
        o: inRange.map(() => 10), h: inRange.map(() => 11), l: inRange.map(() => 9),
        c: inRange.map(() => 10.5), v: inRange.map(() => 1),
      } : { s: 'no_data', nextTime: times.at(-1) });
    }) as typeof fetch;
    const df = new UDFDatafeed('/api');
    try {
      const result = await page(df, { from: monday - day, to: monday, countBack: 390, firstDataRequest: true }, '1');
      assert.equal(result.bars.length, 390, '1D must show the last trading session, not keep returning the empty weekend');
      assert.equal(result.meta?.noData, false);
      assert.equal(urls.length, 2, 'follow the server cursor once rather than repeating the weekend URL');
      assert.ok(Number(urls[1].searchParams.get('to')) <= fridayClose);
    } finally { df.destroy(); Date.now = realNow; }
  });

  test('a fresh intraday history request ending in the past is anchored to its requested end', async () => {
    const end = Math.floor(Date.now() / 60000) * 60 - 5 * 86400;
    const urls: URL[] = [];
    globalThis.fetch = (async (input: string) => {
      const url = new URL(input, 'http://localhost'); urls.push(url);
      const from = Number(url.searchParams.get('from')); const to = Number(url.searchParams.get('to'));
      const times = Array.from({ length: 400 }, (_, i) => end - (400 - i) * 60).filter((time) => time >= from && time < to);
      return Response.json(times.length ? {
        s: 'ok', t: times, coveredFrom: times[0],
        o: times.map(() => 1), h: times.map(() => 1), l: times.map(() => 1), c: times.map(() => 1), v: times.map(() => 1),
      } : { s: 'no_data' });
    }) as typeof fetch;
    const df = new UDFDatafeed('/api');
    try {
      const result = await page(df, { from: end - 390 * 60, to: end, countBack: 390, firstDataRequest: true }, '1');
      assert.equal(result.bars.length, 390);
      assert.equal(urls.length, 1);
      assert.equal(Number(urls[0].searchParams.get('to')), end, 'do not reload today while the library is requesting Friday');
    } finally { df.destroy(); }
  });

  test('does not duplicate the boundary bar when extending', async () => {
    const min = 60;
    const end = Math.floor(Date.now() / 1000 / min) * min;
    const times: number[] = [];
    for (let i = 20_000; i >= 0; i--) times.push(end - i * min);
    globalThis.fetch = ((url: string) => {
      const u = new URL(url, 'http://x');
      // Deliberately inclusive on both ends, the riskier provider behaviour.
      const from = Number(u.searchParams.get('from')), to = Number(u.searchParams.get('to'));
      const inRange = times.filter((t) => t >= from && t <= to);
      const body = inRange.length === 0 ? { s: 'no_data' } : {
        s: 'ok', t: inRange,
        o: inRange.map(() => 10), h: inRange.map(() => 11),
        l: inRange.map(() => 9), c: inRange.map(() => 10.5), v: inRange.map(() => 1),
      };
      return Promise.resolve({
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(JSON.stringify(body)),
        headers: new Headers(),
      });
    }) as unknown as typeof fetch;

    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 300 * min, to: end, countBack: 300, firstDataRequest: true }, '1');
    await page(df, {
      from: end - 12 * 1440 * min, to: end - 8 * 1440 * min, countBack: 200, firstDataRequest: false,
    }, '1');

    const bars = (df as unknown as { seriesCache: Map<string, { bars: { time: number }[] }> })
      .seriesCache.values().next().value!.bars;
    for (let i = 1; i < bars.length; i++) {
      assert.ok(bars[i].time > bars[i - 1].time, `bars must stay strictly ascending at index ${i}`);
    }
    df.destroy();
  });

  test('a cache reset drops the series so it is refetched', async () => {
    const { end, day } = dailyBackend(100);
    const df = new UDFDatafeed('/api');
    await page(df, { from: end - 50 * day, to: end, countBack: 50, firstDataRequest: true });
    assert.equal(fetchCount, 1);

    (df as unknown as { evictHistoryFor(s: string, r: string): void })
      .evictHistoryFor('BTCUSDT', 'D');

    await page(df, { from: end - 50 * day, to: end, countBack: 50, firstDataRequest: false });
    assert.equal(fetchCount, 2, 'an evicted series must be reloaded');
    df.destroy();
  });
});

/**
 * The charting library validates every getBars response against its own bar
 * cache, and rejects one that overlaps without reaching the cache's newest bar:
 * "Incremental update failed. Starting full update. Returned data should be in
 * the requested range."
 *
 * That rejection is not recoverable when the answer comes from a cache. The
 * library retries, a cached response is deterministic, so it gets the identical
 * bad answer and loops — hundreds of times a second. These tests run the
 * library's real check, ported verbatim from `_putToCache` in
 * public/charting_library/bundles/chartapi-local-transport-direct.*.js, so a
 * change that breaks the contract fails here instead of in a browser.
 */
describe('UDFDatafeed against the library cache contract', () => {
  // Datafeeds are destroyed here rather than at the end of each test. A failing
  // assertion skips any cleanup written inline, and `subscribeBars` leaves a 60s
  // interval registered — which keeps Node's event loop alive and hangs the whole
  // run instead of reporting the failure.
  let live: UDFDatafeed[] = [];
  const track = (df: UDFDatafeed) => { live.push(df); return df; };

  afterEach(() => {
    for (const df of live) df.destroy();
    live = [];
    restoreStubs();
  });

  interface CacheBar { time: number }
  let libraryCache: CacheBar[] = [];

  /** Verbatim port of the library's _putToCache. false = "incremental update failed". */
  function putToCache(incoming: CacheBar[]): boolean {
    if (incoming.length === 0) return true;
    const last = incoming[incoming.length - 1];
    if (libraryCache.length === incoming.length
        && libraryCache[0].time === incoming[0].time
        && libraryCache[libraryCache.length - 1].time === last.time) return true;
    if (libraryCache.length !== 0 && last.time === libraryCache[0].time) libraryCache.splice(0, 1);
    if (libraryCache.length !== 0 && last.time >= libraryCache[0].time) {
      const endsAtTip = libraryCache[libraryCache.length - 1].time === last.time;
      libraryCache = [];
      if (!endsAtTip) return false;
    }
    libraryCache = [...incoming, ...libraryCache];
    return true;
  }

  /** The realtime path: subscription callbacks land here, never in _putToCache. */
  function putToCacheNewBar(bar: CacheBar) {
    const n = libraryCache.length;
    const tip = n === 0 ? NaN : libraryCache[n - 1].time;
    if (n === 0 || tip < bar.time) libraryCache.push(bar);
    else if (tip === bar.time) libraryCache[n - 1] = bar;
  }

  const MIN = 60;
  let serverNow = 0;
  let requests = 0;

  function stubMinuteBackend() {
    libraryCache = [];
    requests = 0;
    serverNow = Math.floor(Date.now() / 1000);
    serverNow -= serverNow % MIN;
    (globalThis as Record<string, unknown>).document = {
      hidden: false, addEventListener() {}, removeEventListener() {},
    };
    globalThis.fetch = ((url: string) => {
      requests++;
      const u = new URL(url, 'http://x');
      const from = Number(u.searchParams.get('from'));
      const to = Number(u.searchParams.get('to'));
      const inRange: number[] = [];
      for (let t = serverNow; t >= serverNow - 30 * 1440 * MIN; t -= MIN) {
        if (t >= from && t <= to) inRange.push(t);
      }
      inRange.reverse();
      const body = inRange.length === 0 ? { s: 'no_data' } : {
        s: 'ok', t: inRange,
        o: inRange.map(() => 1), h: inRange.map(() => 1),
        l: inRange.map(() => 1), c: inRange.map(() => 1), v: inRange.map(() => 1),
      };
      return Promise.resolve({
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(''),
        headers: new Headers(),
      });
    }) as unknown as typeof fetch;
  }

  const info = { ticker: 'NVDA', name: 'NVDA' };
  const COUNT = 300;
  const load = (df: UDFDatafeed, from: number, to: number, first: boolean) =>
    new Promise<CacheBar[]>((resolve) => {
      df.getBars(info, '1', { from, to, countBack: COUNT, firstDataRequest: first },
        (b) => resolve(b as CacheBar[]), () => resolve([]));
    });

  test('paging backwards never violates the contract', async () => {
    stubMinuteBackend();
    const df = track(new UDFDatafeed('/api'));

    let to = serverNow;
    assert.equal(putToCache(await load(df, to - COUNT * MIN, to, true)), true, 'first load');

    for (let i = 1; i <= 6; i++) {
      to = libraryCache[0].time / 1000;
      const bars = await load(df, to - COUNT * MIN, to, false);
      assert.equal(putToCache(bars), true, `page -${i} was rejected by the library`);
    }
  });

  test('a first-data request after realtime ticks is not answered from a stale series', async (t) => {
    // The regression this exists for. Realtime bars reach the chart through the
    // subscription callback and never enter the datafeed's series cache, so the
    // library ends up holding bars newer than the series knows about. Replying
    // from that series is rejected as an out-of-range overlap — and because the
    // reply is cached, every retry produces the same rejection, forever.
    stubMinuteBackend();
    // Keep the polling window ahead of the fixture's initial last candle
    // without advancing the cache clock or depending on the wall-clock minute.
    const now = (serverNow + MIN + 5) * 1000;
    t.mock.method(Date, 'now', () => now);
    const df = track(new UDFDatafeed('/api'));

    assert.equal(putToCache(await load(df, serverNow - COUNT * MIN, serverNow, true)), true);

    df.subscribeBars(info, '1', (b) => putToCacheNewBar(b as CacheBar), 'uid-1', () => {});
    for (let i = 0; i < 3; i++) {
      serverNow += MIN;
      internals(df).pollSubscription('uid-1');
      await flush();
      await flush();
    }

    const before = requests;
    const bars = await load(df, serverNow - COUNT * MIN, serverNow, true);

    assert.ok(requests > before, 'must go back to the network, not serve the stale series');
    assert.equal(putToCache(bars), true,
      'the library rejected the response — this is the infinite-loop bug');
  });

  test('cached one-minute paging crosses a task boundary and excludes the next page boundary', async () => {
    stubMinuteBackend();
    const df = track(new UDFDatafeed('/api'));
    await load(df, serverNow - COUNT * MIN, serverNow, true);
    let returned = false;
    const result = new Promise<CacheBar[]>((resolve, reject) => {
      df.getBars(info, '1', { from: serverNow - COUNT * MIN, to: serverNow, countBack: COUNT, firstDataRequest: false },
        (bars) => {
          try { assert.equal(returned, true, 'a cache hit must never call TradingView recursively'); resolve(bars); }
          catch (error) { reject(error); }
        }, reject);
    });
    returned = true;
    const bars = await result;
    assert.ok(bars.every((bar) => bar.time < serverNow * 1000), 'to is exclusive');
    const next = await load(df, bars[0].time / 1000 - COUNT * MIN, bars[0].time / 1000, false);
    assert.ok(next[next.length - 1].time < bars[0].time, 'pages must not overlap');
  });

  test('switching from a year-wide viewport to one minute never requests beyond retention', async () => {
    stubMinuteBackend();
    const original = globalThis.fetch;
    const spans: number[] = [];
    globalThis.fetch = ((input: string) => {
      const url = new URL(input, 'http://x');
      spans.push(Number(url.searchParams.get('to')) - Number(url.searchParams.get('from')));
      return original(input);
    }) as typeof fetch;
    const df = track(new UDFDatafeed('/api'));
    const bars = await load(df, serverNow - 365 * 86400, serverNow, true);
    assert.ok(bars.length > 0);
    assert.ok(spans.every((span) => span <= 2 * 86400), 'a resolution switch must open with at most two days of minute candles');
  });

  test('a first-data request with no realtime activity still uses the cache', async () => {
    // The guard must not cost the prefetch its whole purpose: with nothing newer
    // delivered, the cached series is still exactly right.
    stubMinuteBackend();
    const df = track(new UDFDatafeed('/api'));

    await load(df, serverNow - COUNT * MIN, serverNow, true);
    const before = requests;
    await load(df, serverNow - COUNT * MIN, serverNow, true);

    assert.equal(requests, before, 'a repeat first-data request should stay free');
  });
});

describe('UDFDatafeed bounded exchange pages', () => {
  afterEach(restoreStubs);

  test('loads earlier candles instead of treating a short exchange page as a whole two-day window', async () => {
    const minute = 60;
    const end = Math.floor(Date.now() / 1000 / minute) * minute;
    const times = Array.from({ length: 2000 }, (_, index) => end - (2000 - index) * minute);
    let requests = 0;
    globalThis.fetch = (async (input: string) => {
      requests++;
      const url = new URL(input, 'http://localhost');
      const from = Number(url.searchParams.get('from'));
      const to = Number(url.searchParams.get('to'));
      const page = times.filter((time) => time >= from && time < to).slice(-100);
      return Response.json(page.length ? {
        s: 'ok', t: page, coveredFrom: page[0],
        o: page.map(() => 1), h: page.map(() => 1), l: page.map(() => 1), c: page.map(() => 1), v: page.map(() => 1),
      } : { s: 'no_data' });
    }) as typeof fetch;
    const df = new UDFDatafeed('/api');
    const page = (to: number, firstDataRequest = false) => new Promise<{ bars: { time: number }[]; meta: Record<string, unknown> }>((resolve, reject) => {
      df.getBars({ ticker: 'OKX:BTCUSDT' }, '1', { from: to - 86400, to, countBack: 100, firstDataRequest },
        (bars, meta) => resolve({ bars, meta }), reject);
    });
    try {
      let to = end;
      let previousOldest = Infinity;
      for (let index = 0; index < 8; index++) {
        const result = await page(to, index === 0);
        assert.equal(result.bars.length, 100);
        assert.equal(result.meta.noData, false, 'a provider page limit is not end-of-history');
        assert.ok(result.bars.at(-1)!.time < previousOldest, 'no page overlaps the previous page');
        previousOldest = result.bars[0].time;
        to = previousOldest / 1000;
      }
      assert.equal(requests, 8);
    } finally { df.destroy(); }
  });
});

describe('UDFDatafeed resolution keys', () => {
  afterEach(restoreStubs);

  test('D and 1D are one series, not two', async () => {
    // The library normalises `D` to `1D` before calling getBars, while the chart
    // components and the realtime subscription use the short form. Keying on the
    // raw string filed the prefetch under NVDA-D and the library's request under
    // NVDA-1D, so the prefetch never matched and every chart load paid for two
    // full-history fetches. Observed in a browser: two 56-year requests, 13,844
    // bars, for one daily chart.
    installStubs();
    // Recent timestamps, because the initial window is now a bounded two years
    // rather than sixty. Bars a few seconds after the epoch fall outside any
    // realistic window and would be paged for rather than reused, which says
    // nothing about key normalisation.
    const nowMin = Math.floor(Date.now() / 60_000);
    serverBars = [bar(nowMin - 2, 100), bar(nowMin - 1, 101), bar(nowMin, 102)];
    const df = new UDFDatafeed('/api');

    df.prefetch('NVDA', 'D');
    await wait(10);
    const afterPrefetch = fetchCount;

    await new Promise<void>((resolve) => {
      df.getBars({ ticker: 'NVDA', name: 'NVDA' }, '1D',
        { from: (nowMin - 3) * 60, to: (nowMin + 1) * 60, countBack: 3, firstDataRequest: true },
        () => resolve(), () => resolve());
    });

    assert.equal(fetchCount, afterPrefetch,
      'the library asking for 1D must reuse the series the prefetch loaded as D');
    df.destroy();
  });

  test('the short and long spellings share a cache entry', async () => {
    installStubs();
    serverBars = [bar(1, 100), bar(2, 101)];
    const df = new UDFDatafeed('/api');
    const key = (r: string) =>
      (df as unknown as { seriesKey(s: string, r: string): string }).seriesKey('NVDA', r);

    assert.equal(key('D'), key('1D'));
    assert.equal(key('W'), key('1W'));
    assert.equal(key('M'), key('1M'));
    // Intraday resolutions have only one spelling and must stay distinct.
    assert.notEqual(key('1'), key('D'), "'1' is one minute, not one day");
    assert.notEqual(key('5'), key('15'));
    df.destroy();
  });
});

describe('UDFDatafeed prefetch', () => {
  afterEach(restoreStubs);

  let historyCalls = 0;
  let symbolCalls = 0;
  let holdMs = 0;

  /** A backend that distinguishes the two endpoints and can be made slow. */
  function stubBoth() {
    historyCalls = 0;
    symbolCalls = 0;
    holdMs = 0;
    (globalThis as Record<string, unknown>).document = {
      hidden: false, addEventListener() {}, removeEventListener() {},
    };

    const day = 86_400;
    const end = Math.floor(Date.now() / 1000 / day) * day;
    const times = Array.from({ length: 400 }, (_, i) => end - (399 - i) * day);

    globalThis.fetch = ((url: string, init?: { signal?: AbortSignal }) => {
      const isSymbols = url.includes('/symbols');
      if (isSymbols) symbolCalls++; else historyCalls++;

      const body = isSymbols
        ? { name: 'AAPL', exchange: 'NASDAQ', session: '0930-1600', timezone: 'America/New_York' }
        : {
            s: 'ok', t: times,
            o: times.map(() => 10), h: times.map(() => 11),
            l: times.map(() => 9), c: times.map(() => 10.5), v: times.map(() => 1),
          };
      const res = {
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(JSON.stringify(body)),
        headers: new Headers(),
      };
      if (!holdMs) return Promise.resolve(res);
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => resolve(res), holdMs);
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(t);
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        });
      });
    }) as unknown as typeof fetch;

    return { times, end, day };
  }

  test('shares one history request with the library instead of racing it', async () => {
    // The whole point: the prefetch and the library's own first getBars land
    // within a few hundred ms of each other. Without deduping, this optimisation
    // would double the upstream traffic instead of hiding it.
    const { end, day } = stubBoth();
    holdMs = 30;
    const df = new UDFDatafeed('/api');

    df.prefetch('AAPL', 'D');
    const bars = await new Promise<number>((resolve) => {
      df.getBars({ ticker: 'AAPL', name: 'AAPL' }, 'D',
        { from: end - 300 * day, to: end, countBack: 300, firstDataRequest: true },
        (b) => resolve(b.length), () => resolve(-1));
    });

    assert.ok(bars > 0, 'the library must still get its bars');
    assert.equal(historyCalls, 1, 'prefetch + getBars must cost one request, not two');
    df.destroy();
  });

  test('shares one symbol request with the library', async () => {
    stubBoth();
    holdMs = 30;
    const df = new UDFDatafeed('/api');

    df.prefetch('AAPL', 'D');
    const info = await new Promise<{ ticker: string }>((resolve, reject) => {
      df.resolveSymbol('AAPL', resolve, reject);
    });

    assert.equal(info.ticker, 'AAPL');
    assert.equal(symbolCalls, 1, 'prefetch + resolveSymbol must cost one request');
    df.destroy();
  });

  test('tearing down one chart leaves a shared symbol lookup alive for the others', async () => {
    stubBoth();
    holdMs = 30;
    const first = new UDFDatafeed('/api');
    const second = new UDFDatafeed('/api');
    let disposedCallbacks = 0;
    first.resolveSymbol('aapl', () => disposedCallbacks++, () => disposedCallbacks++);
    const result = new Promise<{ ticker: string }>((resolve, reject) => second.resolveSymbol('AAPL', resolve, reject));
    first.destroy();
    try {
      assert.equal((await result).ticker, 'AAPL');
      assert.equal(symbolCalls, 1);
      assert.equal(disposedCallbacks, 0);
    } finally {
      second.destroy();
    }
  });

  test('a later getBars is answered from memory', async () => {
    const { end, day } = stubBoth();
    const df = new UDFDatafeed('/api');

    df.prefetch('AAPL', 'D');
    await wait(10); // let the warm-up land, as the bundle download would

    const before = historyCalls;
    const bars = await new Promise<number>((resolve) => {
      df.getBars({ ticker: 'AAPL', name: 'AAPL' }, 'D',
        { from: end - 300 * day, to: end, countBack: 300, firstDataRequest: true },
        (b) => resolve(b.length), () => resolve(-1));
    });

    assert.ok(bars > 0);
    assert.equal(historyCalls, before, 'a settled prefetch must cost no further request');
    df.destroy();
  });

  test('a chart torn down mid-prefetch cancels it and calls nothing back', async () => {
    // StrictMode mounts, unmounts and remounts every chart in development.
    stubBoth();
    holdMs = 50;
    const df = new UDFDatafeed('/api');

    let called = false;
    df.prefetch('AAPL', 'D');
    df.getBars({ ticker: 'AAPL', name: 'AAPL' }, 'D',
      { from: 1, to: 2, countBack: 10, firstDataRequest: true },
      () => { called = true; }, () => { called = true; });

    df.destroy();
    await wait(80);
    assert.equal(called, false, 'no callback may fire after destroy');
  });

  test('is inert after destroy', async () => {
    stubBoth();
    const df = new UDFDatafeed('/api');
    df.destroy();
    df.prefetch('AAPL', 'D');
    await wait(10);
    assert.equal(historyCalls, 0);
    assert.equal(symbolCalls, 0);
  });

  test('ignores an empty symbol rather than requesting one', async () => {
    stubBoth();
    const df = new UDFDatafeed('/api');
    df.prefetch('', 'D');
    await wait(10);
    assert.equal(historyCalls + symbolCalls, 0);
    df.destroy();
  });
});

describe('UDFDatafeed onReady', () => {
  test('serves the configuration without a network request', async () => {
    // The library resolves no symbol and requests no bar until onReady calls
    // back, so a round trip for a constant sat at the head of the critical path.
    installStubs();
    fetchCount = 0;
    const df = new UDFDatafeed('/api');
    const config = await new Promise<Record<string, unknown>>((resolve) => df.onReady(resolve));

    assert.equal(fetchCount, 0, 'onReady must not hit the network');
    assert.ok(Array.isArray(config.supported_resolutions));
    assert.equal(config.supports_time, true, 'getServerTime is implemented, so this must stay true');
    assert.ok(Array.isArray(config.exchanges) && (config.exchanges as unknown[]).length > 0,
      'symbol search filters need the real exchange list, not an empty fallback');
    df.destroy();
    restoreStubs();
  });

  test('is asynchronous, as the library requires', async () => {
    // Serving the config from a constant makes a synchronous callback the easy
    // mistake, and the library breaks if onReady resolves before it has finished
    // wiring itself up.
    installStubs();
    const df = new UDFDatafeed('/api');
    let calledBeforeReturn = false;
    let returned = false;
    let called = false;
    df.onReady(() => { called = true; if (!returned) calledBeforeReturn = true; });
    returned = true;

    assert.equal(calledBeforeReturn, false, 'must not call back within the onReady call itself');
    // A real timer, not setImmediate: onReady defers with setTimeout, which runs
    // in a later phase of the event loop than setImmediate does.
    await wait(5);
    assert.equal(called, true, 'but must still call back promptly');
    df.destroy();
    restoreStubs();
  });
});

describe('UDFDatafeed poll scheduling', () => {
  beforeEach(installStubs);
  afterEach(restoreStubs);

  test('does not latch after the first request', async () => {
    const { df } = subscribed();
    serverBars = [bar(1000, 10), bar(1001, 11)];
    fetchCount = 0;
    for (let i = 0; i < 5; i++) { poll(df, 'uid-1'); await flush(); }
    assert.equal(fetchCount, 5, 'every scheduled poll must issue a request');
    df.destroy();
  });

  test('scheduled polls are never throttled, focus polls are', async () => {
    const { df } = subscribed();
    serverBars = [bar(1000, 10)];

    fetchCount = 0;
    poll(df, 'uid-1'); await flush();
    poll(df, 'uid-1'); await flush();
    assert.equal(fetchCount, 2, 'back-to-back scheduled polls must both fire');

    fetchCount = 0;
    poll(df, 'uid-1', true); await flush();
    assert.equal(fetchCount, 0, 'a focus poll inside the refresh floor must be skipped');
    df.destroy();
  });

  test('skips a tick rather than cancelling an open request', async () => {
    const { df } = subscribed();
    serverBars = [bar(1000, 10)];
    fetchDelay = 40;
    fetchCount = 0;

    poll(df, 'uid-1');
    poll(df, 'uid-1'); // fires while the first is still open
    await wait(90);

    assert.equal(fetchCount, 1, 'the open request must be allowed to finish');
    df.destroy();
  });

  test('recovers after a failed request', async () => {
    const { df } = subscribed();
    serverBars = [bar(1000, 10)];
    failNextFetch = true;
    fetchCount = 0;

    poll(df, 'uid-1'); await flush(); await flush();
    poll(df, 'uid-1'); await flush();

    assert.equal(fetchCount, 2, 'a network error must not wedge polling');
    df.destroy();
  });

  test('does not poll while the tab is hidden', async () => {
    const { df } = subscribed();
    serverBars = [bar(1000, 10)];
    (globalThis as unknown as { document: { hidden: boolean } }).document.hidden = true;
    fetchCount = 0;
    poll(df, 'uid-1'); await flush();
    assert.equal(fetchCount, 0, 'backgrounded tabs must not spend API quota');
    df.destroy();
  });
});

describe('UDFDatafeed server clock', () => {
  beforeEach(installStubs);
  afterEach(restoreStubs);

  test('shares one lookup across four panes and advances the cached clock', async (t) => {
    let now = 1_000;
    t.mock.method(performance, 'now', () => now);
    let respond!: (response: Response) => void;
    const response = new Promise<Response>((resolve) => { respond = resolve; });
    globalThis.fetch = () => { fetchCount++; return response; };
    const panes = Array.from({ length: 4 }, () => new UDFDatafeed('/clock-test'));
    const received: number[] = [];
    for (const pane of panes) pane.getServerTime((seconds) => received.push(seconds));
    assert.equal(fetchCount, 1);
    panes[0].destroy();
    respond(Response.json(1795671900));
    await flush();
    assert.deepEqual(received, [1795671900, 1795671900, 1795671900]);

    now += 12_400;
    assert.equal(await new Promise<number>((resolve) => panes[1].getServerTime(resolve)), 1795671912);
    assert.equal(fetchCount, 1);

    now += 17_600;
    globalThis.fetch = async () => { fetchCount++; return Response.json(1795671930); };
    assert.equal(await new Promise<number>((resolve) => panes[2].getServerTime(resolve)), 1795671930);
    assert.equal(fetchCount, 2);
    for (const pane of panes) pane.destroy();
  });

  test('retries failed or malformed clock responses', async () => {
    const df = new UDFDatafeed('/clock-retry');
    const results = [new Response('1795671900', { status: 503 }), new Response('1795671900oops'), Response.json(1795671900)];
    globalThis.fetch = async () => { fetchCount++; return results.shift()!; };
    for (let index = 0; index < 2; index++) {
      df.getServerTime(() => assert.fail('Invalid response must preserve the local clock fallback'));
      await flush();
    }
    assert.equal(await new Promise<number>((resolve) => df.getServerTime(resolve)), 1795671900);
    assert.equal(fetchCount, 3);
    df.destroy();
  });
});

describe('UDFDatafeed teardown', () => {
  beforeEach(installStubs);
  afterEach(restoreStubs);

  test('delivers nothing after unsubscribe', async () => {
    const { df, emitted } = subscribed();
    serverBars = [bar(1000, 10)];
    fetchDelay = 30;

    poll(df, 'uid-1');
    df.unsubscribeBars('uid-1'); // torn down mid-flight
    await wait(80);

    assert.equal(emitted.length, 0);
    df.destroy();
  });

  test('destroy() is idempotent', () => {
    const df = new UDFDatafeed('/api/tradingview');
    df.destroy();
    assert.doesNotThrow(() => df.destroy(), 'StrictMode runs cleanup twice');
  });
});

describe('UDFDatafeed metrics wiring', () => {
  beforeEach(() => { installStubs(); chartMetrics.reset(); chartMetrics.enable(); });
  afterEach(() => { restoreStubs(); chartMetrics.disable(); chartMetrics.reset(); });

  const loadBars = (df: UDFDatafeed) => new Promise<void>((resolve) => {
    const now = Math.floor(Date.now() / 1000);
    df.getBars(symbolInfo, 'D', { from: now - 86400, to: now, firstDataRequest: true },
      () => resolve(), () => resolve());
  });

  test('records the cache outcome and upstream time from response headers', async () => {
    responseHeaders = { 'X-Cache': 'HIT', 'Server-Timing': 'upstream;dur=0, cache;desc="HIT"' };
    serverBars = [bar(1, 100), bar(2, 101)];

    const df = new UDFDatafeed('/api/tradingview');
    await loadBars(df);

    const s = chartMetrics.summary().history;
    assert.equal(s.requests, 1);
    assert.equal(s.cacheHits, 1, 'X-Cache: HIT must be counted as a hit');
    assert.equal(s.barsFetched, 2);
    assert.equal(s.upstreamMs?.p50, 0, 'a hit reports zero upstream, not "missing"');
    df.destroy();
  });

  test('a MISS is counted separately, so hit rate is meaningful', async () => {
    responseHeaders = { 'X-Cache': 'MISS', 'Server-Timing': 'upstream;dur=412, cache;desc="MISS"' };
    serverBars = [bar(1, 100)];

    const df = new UDFDatafeed('/api/tradingview');
    await loadBars(df);

    const s = chartMetrics.summary().history;
    assert.equal(s.cacheHits, 0);
    assert.equal(s.cacheMisses, 1);
    assert.equal(s.upstreamMs?.p50, 412);
    df.destroy();
  });

  test('a failed request is counted as an error, not silently dropped', async () => {
    failNextFetch = true;
    const df = new UDFDatafeed('/api/tradingview');
    await loadBars(df);

    const s = chartMetrics.summary().history;
    assert.equal(s.requests, 1);
    assert.equal(s.errors, 1);
    df.destroy();
  });

  test('reports cached series size so the memory cost stays visible', async () => {
    responseHeaders = { 'X-Cache': 'MISS' };
    serverBars = [bar(1, 100), bar(2, 101), bar(3, 102)];

    const df = new UDFDatafeed('/api/tradingview');
    await loadBars(df);

    const s = chartMetrics.summary().series;
    assert.equal(s.entries, 1);
    assert.equal(s.bars, 3);
    df.destroy();
  });

  test('collects nothing while disabled, and does no work to find that out', async () => {
    chartMetrics.disable();
    responseHeaders = { 'X-Cache': 'MISS' };
    serverBars = [bar(1, 100)];

    const df = new UDFDatafeed('/api/tradingview');
    await loadBars(df);

    assert.equal(chartMetrics.summary().history.requests, 0);
    // The point of the outer guard: a normal page load must not pay for timing
    // calls or header parsing it will immediately throw away.
    assert.equal(headerReads, 0, 'response headers must not be read when metrics are off');
    df.destroy();
  });

  test('reads the headers it needs when enabled', async () => {
    responseHeaders = { 'X-Cache': 'HIT', 'Server-Timing': 'upstream;dur=5' };
    serverBars = [bar(1, 100)];

    const df = new UDFDatafeed('/api/tradingview');
    await loadBars(df);

    assert.ok(headerReads >= 2, 'X-Cache and Server-Timing are both consulted');
    df.destroy();
  });
});

describe('UDFDatafeed lookback windows', () => {
  // Wide enough to always contain the previously-reported bar, so the transition
  // above has something to flush. Follows the library's periodLengthSeconds(res, 10).
  const DAY = 86_400;
  const cases: [string, number][] = [
    ['D', 10 * DAY], ['W', 70 * DAY], ['M', 310 * DAY],
    ['1', 7_200], ['15', 9_000], ['60', 36_000],
  ];

  for (const [resolution, expected] of cases) {
    test(`${resolution} spans ${expected}s`, () => {
      const df = new UDFDatafeed('/api/tradingview');
      assert.equal(internals(df).lookbackSeconds(resolution), expected);
    });
  }
});
