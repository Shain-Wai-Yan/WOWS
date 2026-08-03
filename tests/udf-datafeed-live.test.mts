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

    live().emit('tick', { symbol: 'AAPL', price: 107, timeMs: 30_000 });

    const bar = emitted[emitted.length - 1];
    assert.equal(bar.close, 107, 'price must follow the stream');
    assert.equal(bar.volume, 5000, 'volume must remain the polled figure');
    df.destroy();
  });

  test('a tick that opens a new bar starts it at zero volume, not stream volume', async () => {
    const { df, emitted } = await seeded();
    live().emit('tick', { symbol: 'AAPL', price: 110, timeMs: MIN_MS + 5_000 });

    const bar = emitted[emitted.length - 1];
    assert.equal(bar.time, MIN_MS);
    assert.equal(bar.volume, 0, 'the next poll supplies real volume');
    df.destroy();
  });

  test('the next poll overwrites what the ticks did', async () => {
    const { df, emitted } = await seeded();
    live().emit('tick', { symbol: 'AAPL', price: 107, timeMs: 30_000 });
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
    live().emit('tick', { symbol: 'AAPL', price: 120, timeMs: 10_000 });

    const bar = emitted[emitted.length - 1];
    assert.deepEqual(
      { o: bar.open, h: bar.high, l: bar.low, c: bar.close },
      { o: 100, h: 120, l: 99, c: 120 },
    );
    df.destroy();
  });

  test('drops every tick until a poll has seeded a bar', async () => {
    const df = new UDFDatafeed('/api/tradingview');
    const emitted: Bar[] = [];
    df.subscribeBars(symbolInfo, '1', (b: Bar) => emitted.push(b), 'uid-1');
    await settle();

    live().emit('tick', { symbol: 'AAPL', price: 107, timeMs: 30_000 });
    assert.equal(emitted.length, 0, 'no bar may be fabricated from a tick alone');
    df.destroy();
  });

  test('a daily chart takes the live close without opening a bar', async () => {
    const day = Math.floor(Date.UTC(2026, 0, 5) / 1000);
    const { df, emitted } = await seeded('D', [{ t: day, o: 100, h: 105, l: 99, c: 102, v: 5000 }]);

    live().emit('tick', { symbol: 'AAPL', price: 108, timeMs: day * 1000 + 15 * 3600_000 });

    const bar = emitted[emitted.length - 1];
    assert.equal(bar.time, day * 1000, 'must stay on the same daily bar');
    assert.equal(bar.close, 108);
    assert.equal(bar.volume, 5000);
    df.destroy();
  });

  test('ignores a tick for a different symbol', async () => {
    const { df, emitted } = await seeded();
    const before = emitted.length;
    live().emit('tick', { symbol: 'NVDA', price: 999, timeMs: 30_000 });
    assert.equal(emitted.length, before);
    df.destroy();
  });

  test('does no work while the tab is hidden', async () => {
    const { df, emitted } = await seeded();
    const before = emitted.length;

    (globalThis as Record<string, unknown>).document = {
      hidden: true, addEventListener() {}, removeEventListener() {},
    };
    live().emit('tick', { symbol: 'AAPL', price: 107, timeMs: 30_000 });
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
    if (src && !src.closed) src.emit('tick', { symbol: 'AAPL', price: 999, timeMs: 40_000 });
    assert.equal(emitted.length, before);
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
