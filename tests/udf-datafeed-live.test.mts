/**
 * The live-tick path through the datafeed, end to end from an SSE frame to the
 * bar the charting library receives.
 *
 * Driven through the real `liveTicks` singleton against a stubbed EventSource
 * rather than by calling the private handler, because the wiring between them —
 * refcounting, symbol routing, teardown — is exactly the part that can break
 * without any single unit failing.
 *
 * The invariant these tests exist to protect: **the stream may move the price
 * and must never move the volume.** The feed carries one venue, measured at
 * 2-6% of consolidated volume, so a bar that took its volume from a tick would
 * be wrong by more than an order of magnitude.
 */
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { UDFDatafeed } from '../lib/udf-datafeed.ts';
import { liveTicks } from '../lib/live-ticks.ts';

const MIN_MS = 60_000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const flush = () => new Promise((r) => setImmediate(r));
/**
 * Past the live-ticks reconnect debounce (250ms), with enough margin that a
 * loaded machine cannot turn a pass into a failure. See the same note in
 * tests/live-ticks.test.mts.
 */
const settle = () => wait(500);

interface Bar { time: number; open: number; high: number; low: number; close: number; volume: number }

const symbolInfo = { ticker: 'AAPL', name: 'AAPL' };

// ── stubs ───────────────────────────────────────────────────────────────────

let serverBars: { t: number; o: number; h: number; l: number; c: number; v: number }[] = [];
let sources: FakeEventSource[] = [];

class FakeEventSource {
  url: string;
  closed = false;
  private handlers = new Map<string, ((e: unknown) => void)[]>();

  constructor(url: string) { this.url = url; sources.push(this); }
  addEventListener(t: string, h: (e: unknown) => void) {
    this.handlers.set(t, [...(this.handlers.get(t) ?? []), h]);
  }
  close() { this.closed = true; }
  emit(t: string, data: unknown) {
    for (const h of this.handlers.get(t) ?? []) h({ data: JSON.stringify(data) });
  }
}

const realFetch = globalThis.fetch;
const realDocument = (globalThis as Record<string, unknown>).document;
const realWindow = (globalThis as Record<string, unknown>).window;
const realES = (globalThis as Record<string, unknown>).EventSource;

beforeEach(() => {
  serverBars = [];
  sources = [];

  (globalThis as Record<string, unknown>).document = {
    hidden: false, addEventListener() {}, removeEventListener() {},
  };
  (globalThis as Record<string, unknown>).window = {};
  (globalThis as Record<string, unknown>).EventSource = FakeEventSource;
  process.env.NEXT_PUBLIC_STREAM_URL = 'http://worker.test';

  globalThis.fetch = ((): Promise<unknown> => Promise.resolve({
    json: () => Promise.resolve({
      s: 'ok',
      t: serverBars.map((b) => b.t), o: serverBars.map((b) => b.o),
      h: serverBars.map((b) => b.h), l: serverBars.map((b) => b.l),
      c: serverBars.map((b) => b.c), v: serverBars.map((b) => b.v),
    }),
    text: () => Promise.resolve(''),
    headers: { get: () => null },
  })) as unknown as typeof fetch;
});

afterEach(() => {
  liveTicks.destroy();
  globalThis.fetch = realFetch;
  if (realDocument === undefined) delete (globalThis as Record<string, unknown>).document;
  else (globalThis as Record<string, unknown>).document = realDocument;
  if (realWindow === undefined) delete (globalThis as Record<string, unknown>).window;
  else (globalThis as Record<string, unknown>).window = realWindow;
  if (realES === undefined) delete (globalThis as Record<string, unknown>).EventSource;
  else (globalThis as Record<string, unknown>).EventSource = realES;
  delete process.env.NEXT_PUBLIC_STREAM_URL;
});

interface Internals { pollSubscription(uid: string, throttled?: boolean): void }
const poll = (df: UDFDatafeed, uid: string) =>
  (df as unknown as Internals).pollSubscription(uid);

const live = () => sources[sources.length - 1];

/**
 * A datafeed with one subscription, already seeded by a poll — live ticks are
 * deliberately dropped until a bar exists to fold into, so every test needs this.
 */
async function seeded(resolution = '1', bars = [{ t: 0, o: 100, h: 105, l: 99, c: 102, v: 5000 }]) {
  const df = new UDFDatafeed('/api/tradingview');
  const emitted: Bar[] = [];
  df.subscribeBars(symbolInfo, resolution, (b: Bar) => emitted.push(b), 'uid-1');

  serverBars = bars;
  poll(df, 'uid-1');
  await flush();
  await settle();
  return { df, emitted };
}

// ── tests ───────────────────────────────────────────────────────────────────

describe('datafeed live ticks — the volume invariant', () => {
  test('a tick moves the close and leaves the polled volume alone', async () => {
    const { df, emitted } = await seeded();
    const polled = emitted[emitted.length - 1];
    assert.equal(polled.volume, 5000, 'sanity: the poll seeded real volume');

    live().emit('ticks', [{ symbol: 'AAPL', price: 107, timeMs: 30_000 }]);

    const bar = emitted[emitted.length - 1];
    assert.equal(bar.close, 107, 'price must follow the stream');
    assert.equal(bar.volume, 5000, 'volume must remain the polled figure');
    df.destroy();
  });

  test('a tick that opens a new bar starts it at zero volume, not stream volume', async () => {
    const { df, emitted } = await seeded();
    live().emit('ticks', [{ symbol: 'AAPL', price: 110, timeMs: MIN_MS + 5_000 }]);

    const bar = emitted[emitted.length - 1];
    assert.equal(bar.time, MIN_MS);
    assert.equal(bar.volume, 0, 'the next poll supplies real volume');
    df.destroy();
  });

  test('the next poll overwrites what the ticks did', async () => {
    const { df, emitted } = await seeded();
    live().emit('ticks', [{ symbol: 'AAPL', price: 107, timeMs: 30_000 }]);
    assert.equal(emitted[emitted.length - 1].close, 107);

    // Yahoo disagrees; Yahoo wins.
    serverBars = [{ t: 0, o: 100, h: 106, l: 99, c: 103, v: 7500 }];
    poll(df, 'uid-1');
    await flush();

    const bar = emitted[emitted.length - 1];
    assert.equal(bar.close, 103, 'the poll is authoritative');
    assert.equal(bar.volume, 7500);
    df.destroy();
  });
});

describe('datafeed live ticks — folding', () => {
  test('extends the high without disturbing the open', async () => {
    const { df, emitted } = await seeded();
    live().emit('ticks', [{ symbol: 'AAPL', price: 120, timeMs: 10_000 }]);

    const bar = emitted[emitted.length - 1];
    assert.deepEqual(
      { o: bar.open, h: bar.high, l: bar.low, c: bar.close },
      { o: 100, h: 120, l: 99, c: 120 },
    );
    df.destroy();
  });

  test('drops every tick while no bar has been loaded at all', async () => {
    // Nothing has been fetched for this series and no poll has run, so there is
    // genuinely nothing to fold into — the tick must be dropped rather than
    // become a candle with an invented open and volume.
    const df = new UDFDatafeed('/api/tradingview');
    const emitted: Bar[] = [];
    df.subscribeBars(symbolInfo, '1', (b: Bar) => emitted.push(b), 'uid-1');
    await settle();

    live().emit('ticks', [{ symbol: 'AAPL', price: 107, timeMs: 30_000 }]);
    assert.equal(emitted.length, 0, 'no bar may be fabricated from a tick alone');
    df.destroy();
  });

  /**
   * The ordering production actually uses, which every other test here skips by
   * calling `poll()` by hand: the library loads history, subscribes, and then
   * ticks arrive — with the first poll still a full 60s away.
   *
   * `subscribeBars` schedules its poll with a bare `setInterval`, so nothing
   * seeded `lastBar` until that first poll fired, and `foldTick` discarded
   * every tick until then. Charts froze for a minute after every load, crypto
   * included. See `newestCachedBar` in lib/udf-datafeed.ts.
   */
  test('a tick reaches the chart before the first poll, folding into loaded history', async () => {
    const df = new UDFDatafeed('/api/tradingview');
    const to = Math.floor(Date.now() / MIN_MS) * 60;
    const barTime = to - 60;
    serverBars = [{ t: barTime, o: 100, h: 105, l: 99, c: 102, v: 5000 }];

    await new Promise<void>((resolve) => {
      df.getBars(symbolInfo, '1', { from: to - 3600, to, countBack: 10, firstDataRequest: true },
        () => resolve(), () => resolve());
    });

    const emitted: Bar[] = [];
    df.subscribeBars(symbolInfo, '1', (b: Bar) => emitted.push(b), 'uid-1');
    await settle();

    live().emit('ticks', [{ symbol: 'AAPL', price: 107, timeMs: barTime * 1000 + 30_000 }]);

    assert.equal(emitted.length, 1, 'the tick must not wait out the 60s poll interval');
    assert.equal(emitted[0].close, 107, 'the price must follow the stream');
    assert.equal(emitted[0].volume, 5000, "and carry history's volume, never the stream's");
    df.destroy();
  });

  /**
   * On 60m and up, and D/W/M, a tick past the current bar cannot fold — the
   * boundary depends on the exchange session, which lib/live-bar.ts refuses to
   * guess. Only a poll can open the next bar, and the scheduled one is up to 60
   * seconds away, so the chart sat visibly still through every rollover. It now
   * brings that poll forward instead.
   */
  test('a rolled-over hourly bar polls immediately instead of waiting out the cycle', async () => {
    const hour = Date.UTC(2026, 0, 5, 10, 0, 0);
    const { df, emitted } = await seeded('60', [{ t: hour / 1000, o: 100, h: 105, l: 99, c: 102, v: 5000 }]);
    const before = emitted.length;

    // The next hour's bar exists upstream; only a poll can bring it over.
    const nextHour = hour + 3600_000;
    serverBars = [
      { t: hour / 1000, o: 100, h: 105, l: 99, c: 102, v: 5000 },
      { t: nextHour / 1000, o: 102, h: 104, l: 101, c: 103, v: 1200 },
    ];

    live().emit('ticks', [{ symbol: 'AAPL', price: 106, timeMs: nextHour + 60_000 }]);
    await flush();

    assert.ok(emitted.length > before, 'the rollover must trigger a catch-up poll');
    assert.equal(emitted[emitted.length - 1].time, nextHour, 'and open the new bar');
    df.destroy();
  });

  test('a tick inside the open hourly bar folds without spending a poll', async () => {
    const hour = Date.UTC(2026, 0, 5, 10, 0, 0);
    const { df, emitted } = await seeded('60', [{ t: hour / 1000, o: 100, h: 105, l: 99, c: 102, v: 5000 }]);

    let fetches = 0;
    const previous = globalThis.fetch;
    globalThis.fetch = ((...args: unknown[]) => {
      fetches++;
      return (previous as (...a: unknown[]) => Promise<unknown>)(...args);
    }) as unknown as typeof fetch;

    live().emit('ticks', [{ symbol: 'AAPL', price: 106, timeMs: hour + 40 * 60_000 }]);
    await flush();

    assert.equal(fetches, 0, 'a tick that folds normally must not cost a request');
    assert.equal(emitted[emitted.length - 1].close, 106);
    globalThis.fetch = previous;
    df.destroy();
  });

  test('a daily chart takes the live close without opening a bar', async () => {
    const day = Math.floor(Date.UTC(2026, 0, 5) / 1000);
    const { df, emitted } = await seeded('D', [{ t: day, o: 100, h: 105, l: 99, c: 102, v: 5000 }]);

    live().emit('ticks', [{ symbol: 'AAPL', price: 108, timeMs: day * 1000 + 15 * 3600_000 }]);

    const bar = emitted[emitted.length - 1];
    assert.equal(bar.time, day * 1000, 'must stay on the same daily bar');
    assert.equal(bar.close, 108);
    assert.equal(bar.volume, 5000);
    df.destroy();
  });

  test('ignores a tick for a different symbol', async () => {
    const { df, emitted } = await seeded();
    const before = emitted.length;
    live().emit('ticks', [{ symbol: 'NVDA', price: 999, timeMs: 30_000 }]);
    assert.equal(emitted.length, before);
    df.destroy();
  });

  test('does no work while the tab is hidden', async () => {
    const { df, emitted } = await seeded();
    const before = emitted.length;

    (globalThis as Record<string, unknown>).document = {
      hidden: true, addEventListener() {}, removeEventListener() {},
    };
    live().emit('ticks', [{ symbol: 'AAPL', price: 107, timeMs: 30_000 }]);
    assert.equal(emitted.length, before, 'a chart nobody is watching costs nothing');
    df.destroy();
  });
});

describe('datafeed live ticks — lifecycle', () => {
  test('two datafeeds on one symbol share a single connection', async () => {
    // The /stocks/[symbol] case: two charts, one ticker, two UDFDatafeed instances.
    const a = new UDFDatafeed('/api/tradingview');
    const b = new UDFDatafeed('/api/tradingview');
    a.subscribeBars(symbolInfo, '1', () => {}, 'uid-a');
    b.subscribeBars(symbolInfo, '1', () => {}, 'uid-b');
    await settle();

    assert.equal(sources.filter((s) => !s.closed).length, 1,
      'a second chart must not open a second stream');
    a.destroy();
    b.destroy();
  });

  test('one chart closing leaves the other still streaming', async () => {
    const a = new UDFDatafeed('/api/tradingview');
    const b = new UDFDatafeed('/api/tradingview');
    a.subscribeBars(symbolInfo, '1', () => {}, 'uid-a');
    b.subscribeBars(symbolInfo, '1', () => {}, 'uid-b');
    await settle();

    a.destroy();
    await settle();
    assert.equal(sources.filter((s) => !s.closed).length, 1);
    b.destroy();
  });

  test('destroy releases the stream', async () => {
    const { df } = await seeded();
    df.destroy();
    await settle();
    assert.ok(sources.every((s) => s.closed), 'no stream should outlive the last chart');
  });

  test('a torn-down subscription stops receiving ticks', async () => {
    const { df, emitted } = await seeded();
    df.unsubscribeBars('uid-1');
    const before = emitted.length;

    // The frame can still arrive in the window before the worker unsubscribes.
    const src = sources[sources.length - 1];
    if (src && !src.closed) src.emit('ticks', [{ symbol: 'AAPL', price: 999, timeMs: 40_000 }]);
    assert.equal(emitted.length, before);
    df.destroy();
  });
});

/**
 * `prefetch()` is called at chart mount, in parallel with the 2.1MB library
 * bundle download — before the library has resolved the symbol or fetched any
 * history, let alone called `subscribeBars`. Before this, the live connection
 * only opened once the library called `subscribeBars` itself, which — because
 * that call happens only after `resolveSymbol` and the first `getBars` both
 * complete — meant the EventSource did not even begin connecting until the
 * chart had otherwise fully booted. Reported in production as a ~45s wait
 * before the first live tick. These tests protect the fix: the connection must
 * open at `prefetch()`, not at `subscribeBars()`.
 */
describe('datafeed live ticks — prefetch warms the connection early', () => {
  // Symbol subscriptions go through liveTicks' own debounce (see
  // RECONNECT_DEBOUNCE_MS in lib/live-ticks.ts) so a burst of subscribe calls in
  // one tick of work settles into one connection rather than several — `settle()`
  // clears that debounce, not any behaviour specific to `prefetch`.

  test('prefetch opens the live connection before subscribeBars is ever called', async () => {
    const df = new UDFDatafeed('/api/tradingview');
    df.prefetch('AAPL', '1');
    await settle();

    assert.equal(sources.length, 1, 'the EventSource must open at prefetch, not at subscribeBars');
    df.destroy();
  });

  test('a later subscribeBars for the same symbol shares the prewarmed connection', async () => {
    const df = new UDFDatafeed('/api/tradingview');
    df.prefetch('AAPL', '1');
    await settle();
    assert.equal(sources.length, 1);

    const emitted: Bar[] = [];
    df.subscribeBars(symbolInfo, '1', (b: Bar) => emitted.push(b), 'uid-1');
    await settle();

    assert.equal(sources.filter((s) => !s.closed).length, 1,
      'subscribeBars must not open a second connection for a symbol prefetch already warmed');
    df.destroy();
  });

  test('a tick delivered while only prefetch is subscribed reaches the chart once subscribeBars attaches', async () => {
    // The realistic race this covers: ticks can arrive on the prewarmed
    // connection before the library has gotten around to calling subscribeBars.
    const df = new UDFDatafeed('/api/tradingview');
    df.prefetch('AAPL', '1');
    await settle();

    live().emit('ready', { accepted: ['AAPL'], rejected: [], unsupported: [] });
    live().emit('ticks', [{ symbol: 'AAPL', price: 111, timeMs: 1 }]); // seen only by prefetch's no-op listener

    const emitted: Bar[] = [];
    df.subscribeBars(symbolInfo, '1', (b: Bar) => emitted.push(b), 'uid-1');
    serverBars = [{ t: 0, o: 100, h: 105, l: 99, c: 102, v: 5000 }];
    poll(df, 'uid-1');
    await flush();

    live().emit('ticks', [{ symbol: 'AAPL', price: 107, timeMs: 30_000 }]);
    assert.equal(emitted[emitted.length - 1]?.close, 107, 'ticks after subscribeBars must still reach the chart');
    df.destroy();
  });

  test('destroy before subscribeBars releases the prewarmed connection (StrictMode mount/cleanup/mount)', async () => {
    const df = new UDFDatafeed('/api/tradingview');
    df.prefetch('AAPL', '1');
    await settle();
    df.destroy();
    await settle();

    assert.ok(sources.every((s) => s.closed), 'a chart torn down before the library finishes must not leak the stream');
  });

  test('calling prefetch twice does not duplicate the prewarm subscription', async () => {
    const df = new UDFDatafeed('/api/tradingview');
    df.prefetch('AAPL', '1');
    df.prefetch('AAPL', '1'); // e.g. a retry — must release the first warm-up, not stack a second
    await settle();

    assert.equal(sources.filter((s) => !s.closed).length, 1);
    df.destroy();
  });
});

describe('datafeed live ticks — when the stream is unavailable', () => {
  test('an unsupported symbol charts normally on the poll alone', async () => {
    const df = new UDFDatafeed('/api/tradingview');
    const emitted: Bar[] = [];
    // An international listing: no free live feed exists for it.
    df.subscribeBars({ ticker: 'AIR.PA', name: 'AIR.PA' }, '1', (b: Bar) => emitted.push(b), 'uid-1');

    serverBars = [{ t: 0, o: 100, h: 105, l: 99, c: 102, v: 5000 }];
    poll(df, 'uid-1');
    await flush();
    await settle();

    assert.equal(sources.length, 0, 'no connection should be opened for it');
    assert.equal(emitted.length, 1, 'the poll still drives the chart');
    df.destroy();
  });

  test('with the stream unconfigured the datafeed behaves exactly as before', async () => {
    delete process.env.NEXT_PUBLIC_STREAM_URL;

    const df = new UDFDatafeed('/api/tradingview');
    const emitted: Bar[] = [];
    df.subscribeBars(symbolInfo, '1', (b: Bar) => emitted.push(b), 'uid-1');

    serverBars = [{ t: 0, o: 100, h: 105, l: 99, c: 102, v: 5000 }];
    poll(df, 'uid-1');
    await flush();
    await settle();

    assert.equal(sources.length, 0);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].volume, 5000);
    df.destroy();
  });
});

/**
 * Delivery to the chart is batched to one animation frame.
 *
 * Eight synced charts each taking a synchronous cross-iframe update on every
 * tick frame is eight main-thread jolts competing with whatever the user is
 * doing. These tests pin the batching *and* the two things it must not break:
 * distinct closed bars must all survive, and an environment with no frames must
 * still deliver.
 *
 * Node has no `requestAnimationFrame`, so without this stub the datafeed takes
 * its synchronous fallback and the batching path is never exercised at all.
 */
describe('realtime delivery is coalesced per frame', () => {
  let frames: (() => void)[] = [];

  const installRaf = () => {
    frames = [];
    (globalThis as Record<string, unknown>).requestAnimationFrame =
      (cb: () => void) => { frames.push(cb); return frames.length; };
    (globalThis as Record<string, unknown>).cancelAnimationFrame = () => {};
  };
  const removeRaf = () => {
    delete (globalThis as Record<string, unknown>).requestAnimationFrame;
    delete (globalThis as Record<string, unknown>).cancelAnimationFrame;
  };
  /** Runs whatever the datafeed scheduled, as the browser would on the next frame. */
  const nextFrame = () => { const due = frames.splice(0); for (const cb of due) cb(); };

  test('several ticks on the same bar reach the chart once', async () => {
    const { df, emitted } = await seeded();
    installRaf();
    try {
      const before = emitted.length;
      live().emit('ticks', [{ symbol: 'AAPL', price: 103, timeMs: 10_000 }]);
      live().emit('ticks', [{ symbol: 'AAPL', price: 104, timeMs: 20_000 }]);
      live().emit('ticks', [{ symbol: 'AAPL', price: 107, timeMs: 30_000 }]);

      assert.equal(emitted.length, before, 'nothing may reach the chart before the frame');
      nextFrame();
      assert.equal(emitted.length, before + 1, 'three revisions of one bar are one delivery');
      assert.equal(emitted[emitted.length - 1].close, 107, 'and it carries the newest price');
    } finally { removeRaf(); df.destroy(); }
  });

  test('distinct bars are all delivered, in order', async () => {
    const { df, emitted } = await seeded();
    installRaf();
    try {
      const before = emitted.length;
      // Each tick opens a later bar, so these are three different bars — the
      // catch-up case. Coalescing by "keep only the newest" would lose two of
      // them and leave gaps the chart cannot fill in.
      live().emit('ticks', [{ symbol: 'AAPL', price: 110, timeMs: MIN_MS + 5_000 }]);
      live().emit('ticks', [{ symbol: 'AAPL', price: 111, timeMs: 2 * MIN_MS + 5_000 }]);
      live().emit('ticks', [{ symbol: 'AAPL', price: 112, timeMs: 3 * MIN_MS + 5_000 }]);

      nextFrame();
      const delivered = emitted.slice(before);
      assert.equal(delivered.length, 3, 'no bar may be dropped');
      const times = delivered.map((b) => b.time);
      assert.deepEqual([...times].sort((a, b) => a - b), times, 'and they must stay ascending');
    } finally { removeRaf(); df.destroy(); }
  });

  test('with no frames available, delivery stays synchronous', async () => {
    // The fallback every other test in this file relies on without saying so.
    // Buffering where nothing will ever flush would strand the bar: node has no
    // `requestAnimationFrame`, and neither does a backgrounded tab.
    const { df, emitted } = await seeded();
    assert.equal(
      typeof (globalThis as Record<string, unknown>).requestAnimationFrame,
      'undefined',
      'sanity: this test is only meaningful without rAF',
    );

    const before = emitted.length;
    live().emit('ticks', [{ symbol: 'AAPL', price: 107, timeMs: 30_000 }]);
    assert.equal(emitted.length, before + 1, 'the bar must reach the chart immediately');
    df.destroy();
  });

  test('unsubscribing before the frame drops the buffered bar', async () => {
    const { df, emitted } = await seeded();
    installRaf();
    try {
      const before = emitted.length;
      live().emit('ticks', [{ symbol: 'AAPL', price: 107, timeMs: 30_000 }]);
      df.unsubscribeBars('uid-1');
      nextFrame();
      assert.equal(emitted.length, before, 'a gone listener must not be called');
    } finally { removeRaf(); df.destroy(); }
  });
});
