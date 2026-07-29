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

const realFetch = globalThis.fetch;
const realDocument = (globalThis as Record<string, unknown>).document;

function installStubs() {
  serverBars = [];
  fetchCount = 0;
  fetchDelay = 0;
  failNextFetch = false;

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
    assert.equal(r.meta?.nextTime, 1747353600, 'nextTime must reach the library');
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
