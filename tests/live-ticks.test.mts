/**
 * Client-side tick fan-out, against a stubbed EventSource.
 *
 * The behaviour worth protecting is the connection count. Every chart builds
 * its own datafeed and /stocks/[symbol] renders two charts of one symbol, so
 * the failure this guards against is a page quietly opening N connections and
 * spending N of the worker's 50-per-key symbol slots on the same ticker.
 */
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { LiveTickSource } from '../lib/live-ticks.ts';

const DEBOUNCE_MS = 250;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/**
 * Long enough for the reconnect debounce to fire and settle.
 *
 * The margin over the debounce is generous on purpose. A tighter one passed
 * consistently on an idle machine and failed roughly one run in seven when the
 * suite shared a CPU with a build — a flaky test is worse than a slow one.
 */
const settle = () => wait(DEBOUNCE_MS + 250);

// ── EventSource stub ────────────────────────────────────────────────────────

interface StubSource {
  url: string;
  closed: boolean;
  readyState: number;
  emit(type: string, data: unknown): void;
  open(): void;
  /** A hiccup the real browser would retry on its own — readyState stays CONNECTING. */
  failTransient(): void;
  /** A fatal response (bad status/content-type) the browser will never retry — readyState becomes CLOSED. */
  failFatal(): void;
}

let opened: StubSource[] = [];

/**
 * Mirrors just enough of the real EventSource state machine for the
 * CONNECTING-vs-CLOSED branch in live-ticks.ts to be exercised honestly: a
 * transient failure leaves the browser mid-retry (CONNECTING), and only a
 * fatal one reaches CLOSED, which is the one case our own code must react to.
 */
class FakeEventSource {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;

  url: string;
  closed = false;
  readyState = FakeEventSource.CONNECTING;
  private handlers = new Map<string, ((e: unknown) => void)[]>();

  constructor(url: string) {
    this.url = url;
    opened.push(this as unknown as StubSource);
  }

  addEventListener(type: string, handler: (e: unknown) => void) {
    const list = this.handlers.get(type) ?? [];
    list.push(handler);
    this.handlers.set(type, list);
  }

  close() {
    this.closed = true;
    this.readyState = FakeEventSource.CLOSED;
  }

  emit(type: string, data: unknown) {
    for (const h of this.handlers.get(type) ?? []) h({ data: JSON.stringify(data) });
  }

  open() {
    this.readyState = FakeEventSource.OPEN;
    for (const h of this.handlers.get('open') ?? []) h({});
  }

  failTransient() {
    this.readyState = FakeEventSource.CONNECTING;
    for (const h of this.handlers.get('error') ?? []) h({});
  }

  failFatal() {
    this.readyState = FakeEventSource.CLOSED;
    for (const h of this.handlers.get('error') ?? []) h({});
  }
}

const realWindow = (globalThis as Record<string, unknown>).window;
const realES = (globalThis as Record<string, unknown>).EventSource;

let source: LiveTickSource;

beforeEach(() => {
  opened = [];
  (globalThis as Record<string, unknown>).window = {};
  (globalThis as Record<string, unknown>).EventSource = FakeEventSource;
  process.env.NEXT_PUBLIC_STREAM_URL = 'http://worker.test';
  source = new LiveTickSource();
});

afterEach(() => {
  source.destroy();
  if (realWindow === undefined) delete (globalThis as Record<string, unknown>).window;
  else (globalThis as Record<string, unknown>).window = realWindow;
  if (realES === undefined) delete (globalThis as Record<string, unknown>).EventSource;
  else (globalThis as Record<string, unknown>).EventSource = realES;
  delete process.env.NEXT_PUBLIC_STREAM_URL;
});

/** The last connection opened, which is the live one. */
const current = () => opened[opened.length - 1];

// ── tests ───────────────────────────────────────────────────────────────────

describe('LiveTickSource connections', () => {
  test('opens one connection for one symbol', async () => {
    source.subscribe('AAPL', () => {});
    await settle();
    assert.equal(opened.length, 1);
    assert.match(current().url, /symbols=AAPL/);
  });

  test('two charts on one symbol share a single connection', async () => {
    // The /stocks/[symbol] case: candlestick + baseline, same ticker.
    source.subscribe('AAPL', () => {});
    source.subscribe('AAPL', () => {});
    await settle();

    const live = opened.filter((s) => !s.closed);
    assert.equal(live.length, 1, 'must not open a second stream for the same symbol');
    assert.match(current().url, /symbols=AAPL$/);
  });

  test('coalesces a burst of subscriptions into one connection', async () => {
    source.subscribe('AAPL', () => {});
    source.subscribe('NVDA', () => {});
    source.subscribe('MSFT', () => {});
    await settle();

    assert.equal(opened.filter((s) => !s.closed).length, 1);
    assert.match(decodeURIComponent(current().url), /symbols=AAPL,MSFT,NVDA/);
  });

  test('closes the connection once the last chart goes', async () => {
    const off = source.subscribe('AAPL', () => {});
    await settle();
    off();
    await settle();
    assert.ok(opened.every((s) => s.closed), 'no connection should remain open');
  });

  test('keeps streaming while one of two charts remains', async () => {
    const offA = source.subscribe('AAPL', () => {});
    source.subscribe('AAPL', () => {});
    await settle();
    offA();
    await settle();
    assert.equal(opened.filter((s) => !s.closed).length, 1);
  });

  test('a repeated unsubscribe does not release another chart\'s slot', async () => {
    const offA = source.subscribe('AAPL', () => {});
    source.subscribe('AAPL', () => {});
    await settle();

    offA();
    offA();
    offA();
    await settle();
    assert.equal(opened.filter((s) => !s.closed).length, 1, 'second chart still needs the feed');
  });
});

describe('LiveTickSource delivery', () => {
  test('routes a tick to the right listener only', async () => {
    const apple: number[] = [];
    const nvidia: number[] = [];
    source.subscribe('AAPL', (t) => apple.push(t.price));
    source.subscribe('NVDA', (t) => nvidia.push(t.price));
    await settle();

    current().emit('ticks', [{ symbol: 'AAPL', price: 101, timeMs: 1 }]);
    assert.deepEqual(apple, [101]);
    assert.deepEqual(nvidia, []);
  });

  test('a single batched frame fans multiple symbols out to their own listeners', async () => {
    // This is the whole point of the worker sending one frame per flush rather
    // than one per symbol: a watchlist watching several symbols must still see
    // every one of them update from one physical SSE frame.
    const apple: number[] = [];
    const nvidia: number[] = [];
    const tesla: number[] = [];
    source.subscribe('AAPL', (t) => apple.push(t.price));
    source.subscribe('NVDA', (t) => nvidia.push(t.price));
    source.subscribe('TSLA', (t) => tesla.push(t.price));
    await settle();

    current().emit('ticks', [
      { symbol: 'AAPL', price: 101, timeMs: 1 },
      { symbol: 'NVDA', price: 900, timeMs: 1 },
      { symbol: 'TSLA', price: 250, timeMs: 1 },
    ]);

    assert.deepEqual(apple, [101]);
    assert.deepEqual(nvidia, [900]);
    assert.deepEqual(tesla, [250]);
  });

  test('a symbol absent from a batch is simply untouched, not cleared', async () => {
    const apple: number[] = [];
    const nvidia: number[] = [];
    source.subscribe('AAPL', (t) => apple.push(t.price));
    source.subscribe('NVDA', (t) => nvidia.push(t.price));
    await settle();

    current().emit('ticks', [{ symbol: 'AAPL', price: 101, timeMs: 1 }]);
    current().emit('ticks', [{ symbol: 'NVDA', price: 900, timeMs: 2 }]); // AAPL absent this flush
    assert.deepEqual(apple, [101], 'AAPL must not receive a spurious update');
    assert.deepEqual(nvidia, [900]);
  });

  test('delivers to every listener on a shared symbol', async () => {
    const seen: string[] = [];
    source.subscribe('AAPL', () => seen.push('chart1'));
    source.subscribe('AAPL', () => seen.push('chart2'));
    await settle();

    current().emit('ticks', [{ symbol: 'AAPL', price: 101, timeMs: 1 }]);
    assert.deepEqual(seen.sort(), ['chart1', 'chart2']);
  });

  test('one throwing listener does not starve the others', async () => {
    const seen: string[] = [];
    source.subscribe('AAPL', () => { throw new Error('boom'); });
    source.subscribe('AAPL', () => seen.push('ok'));
    await settle();

    current().emit('ticks', [{ symbol: 'AAPL', price: 101, timeMs: 1 }]);
    assert.deepEqual(seen, ['ok']);
  });

  test('ignores a tick for a symbol nobody is watching', async () => {
    const seen: number[] = [];
    source.subscribe('AAPL', (t) => seen.push(t.price));
    await settle();

    current().emit('ticks', [{ symbol: 'TSLA', price: 5, timeMs: 1 }]);
    assert.deepEqual(seen, []);
  });

  test('survives a malformed frame', async () => {
    const seen: number[] = [];
    source.subscribe('AAPL', (t) => seen.push(t.price));
    await settle();

    // Raw invalid JSON, through the same path a real frame takes.
    const es = current() as unknown as { emit(t: string, d: unknown): void };
    assert.doesNotThrow(() => es.emit('ticks', undefined));
    current().emit('ticks', [{ symbol: 'AAPL', price: 7, timeMs: 1 }]);
    assert.deepEqual(seen, [7], 'a bad frame must not break the stream');
  });

  test('survives a frame that is valid JSON but not an array', async () => {
    const seen: number[] = [];
    source.subscribe('AAPL', (t) => seen.push(t.price));
    await settle();

    // A single object, not a batch — the shape `event: tick` used to send.
    // The new listener only understands arrays; this must be ignored, not thrown.
    current().emit('ticks', { symbol: 'AAPL', price: 999, timeMs: 1 });
    assert.deepEqual(seen, [], 'a non-array payload must be dropped, not partially parsed');

    current().emit('ticks', [{ symbol: 'AAPL', price: 7, timeMs: 1 }]);
    assert.deepEqual(seen, [7], 'a subsequent well-formed batch must still work');
  });
});

describe('LiveTickSource symbol routing', () => {
  test('subscribes by upstream spelling, so BTCUSD and BTCUSDT are one slot', async () => {
    source.subscribe('BTCUSD', () => {});
    source.subscribe('BINANCE:BTCUSDT', () => {});
    await settle();

    assert.equal(opened.filter((s) => !s.closed).length, 1);
    assert.match(decodeURIComponent(current().url), /symbols=BTCUSDT$/);
  });

  test('delivers upstream-keyed ticks to a chart that asked in USD spelling', async () => {
    const seen: number[] = [];
    source.subscribe('BTCUSD', (t) => seen.push(t.price));
    await settle();

    current().emit('ticks', [{ symbol: 'BTCUSDT', price: 64000, timeMs: 1 }]);
    assert.deepEqual(seen, [64000]);
  });

  test('an unsupported symbol opens no connection at all', async () => {
    const off = source.subscribe('AIR.PA', () => {});
    await settle();
    assert.equal(opened.length, 0);
    assert.doesNotThrow(off);
  });
});

describe('LiveTickSource status', () => {
  test('reports streaming once the worker accepts a symbol', async () => {
    const states: boolean[] = [];
    source.onStatusChange((s) => states.push(s));
    source.subscribe('AAPL', () => {});
    await settle();

    current().emit('ready', { accepted: ['AAPL'], rejected: [], unsupported: [] });
    assert.deepEqual(states, [false, true]);
  });

  test('does not claim to be live when every symbol was rejected', async () => {
    const states: boolean[] = [];
    source.onStatusChange((s) => states.push(s));
    source.subscribe('AAPL', () => {});
    await settle();

    // Worker is up but out of slots — the badge must not say Live.
    current().emit('ready', { accepted: [], rejected: ['AAPL'], unsupported: [] });
    assert.deepEqual(states, [false], 'no transition to streaming');
  });

  test('drops back to not-streaming when the connection fails', async () => {
    const states: boolean[] = [];
    source.onStatusChange((s) => states.push(s));
    source.subscribe('AAPL', () => {});
    await settle();
    current().emit('ready', { accepted: ['AAPL'], rejected: [], unsupported: [] });

    current().failTransient();
    assert.equal(states[states.length - 1], false);
  });
});

/**
 * `isSymbolAccepted` exists because `onStatusChange` alone conflates every
 * symbol on the connection: one accepted crypto pair keeps `isStreaming` true
 * for the whole page, including for an equity symbol that was rejected or
 * simply hasn't had its own `ready` yet. A per-symbol grid — the multi-chart
 * dashboard — needs to ask about the one it actually has on screen, not the
 * connection as a whole.
 */
describe('LiveTickSource per-symbol acceptance', () => {
  test('a symbol is not accepted before any ready event has named it', () => {
    source.subscribe('AAPL', () => {});
    assert.equal(source.isSymbolAccepted('AAPL'), false);
  });

  test('accepting one symbol does not accept another sharing the connection', async () => {
    source.subscribe('AAPL', () => {});
    source.subscribe('BTCUSDT', () => {});
    await settle();

    current().emit('ready', { accepted: ['BTCUSDT'], rejected: ['AAPL'], unsupported: [] });

    assert.equal(source.isSymbolAccepted('BTCUSDT'), true);
    assert.equal(source.isSymbolAccepted('AAPL'), false);
  });

  test('notifies accepted-change listeners on ready', async () => {
    let fired = 0;
    source.onAcceptedChange(() => { fired += 1; });
    source.subscribe('AAPL', () => {});
    await settle();

    current().emit('ready', { accepted: ['AAPL'], rejected: [], unsupported: [] });
    assert.equal(fired, 1);
  });

  test('a symbol stops reading as accepted once the connection drops', async () => {
    source.subscribe('AAPL', () => {});
    await settle();
    current().emit('ready', { accepted: ['AAPL'], rejected: [], unsupported: [] });
    assert.equal(source.isSymbolAccepted('AAPL'), true);

    current().failFatal();
    assert.equal(
      source.isSymbolAccepted('AAPL'),
      false,
      'a symbol must not read as live once the worker is unreachable',
    );
  });

  test('a later ready event replaces the accepted set rather than adding to it', async () => {
    source.subscribe('AAPL', () => {});
    await settle();
    current().emit('ready', { accepted: ['AAPL'], rejected: [], unsupported: [] });
    assert.equal(source.isSymbolAccepted('AAPL'), true);

    // The worker ran out of room on a reconnect; AAPL is no longer in the set.
    current().emit('ready', { accepted: [], rejected: ['AAPL'], unsupported: [] });
    assert.equal(source.isSymbolAccepted('AAPL'), false);
  });
});

/**
 * The behaviour these protect: a real EventSource retries a transient failure
 * on its own, natively, in a few seconds — but only reaches `readyState ===
 * CLOSED` on a fatal one it will never retry. The bug this replaced treated
 * every failure as fatal, closing and manually rebuilding the connection with
 * a 2s-4s-8s-16s-32s ramp regardless of which kind it was — turning any single
 * transient hiccup (a cold container's first request, in particular) into tens
 * of seconds of dead air before a single tick arrived. See lib/live-ticks.ts.
 */
describe('LiveTickSource reconnection', () => {
  test('a transient failure is left for the browser — no close, no manual reconnect', async () => {
    source.subscribe('AAPL', () => {});
    await settle();
    assert.equal(opened.length, 1);

    current().failTransient();
    await wait(300); // well under the 1s first-retry floor

    assert.equal(opened.length, 1, 'must not open a second connection');
    assert.equal(current().closed, false, 'must not close the one the browser is already retrying');
  });

  test('a fatal failure closes the connection and reconnects quickly', async () => {
    source.subscribe('AAPL', () => {});
    await settle();
    const first = current();

    first.failFatal();
    assert.equal(first.closed, true, 'a CLOSED failure is one the browser will not retry itself');

    await wait(1_200); // past the 1s first-retry floor
    assert.equal(opened.length, 2, 'must rebuild the connection itself');
  });

  test('resets to a fast retry once a connection has opened again', async () => {
    source.subscribe('AAPL', () => {});
    await settle();

    opened[0].failFatal();
    await wait(1_200);
    assert.equal(opened.length, 2, 'first reconnect at the fast tier');

    opened[1].open(); // a real success — clears the backoff
    opened[1].failFatal();
    await wait(1_200); // still the fast tier, not the doubled one
    assert.equal(opened.length, 3, 'a fresh failure after a real open must not inherit the old backoff');
  });

  test('backs off further on consecutive failures with no successful open between them', async () => {
    source.subscribe('AAPL', () => {});
    await settle();

    opened[0].failFatal();
    await wait(1_200);
    assert.equal(opened.length, 2, 'first reconnect at ~1s');

    // Fails again without ever opening — the ramp must still protect a
    // genuinely down worker from being hammered every second.
    opened[1].failFatal();
    await wait(1_200);
    assert.equal(opened.length, 2, 'too soon for the doubled ~2s wait');

    await wait(1_200); // total ~2.4s, past the doubled wait
    assert.equal(opened.length, 3);
  });
});

describe('LiveTickSource when disabled', () => {
  test('never connects without NEXT_PUBLIC_STREAM_URL', async () => {
    delete process.env.NEXT_PUBLIC_STREAM_URL;
    const off = new LiveTickSource().subscribe('AAPL', () => {});
    await settle();
    assert.equal(opened.length, 0);
    assert.doesNotThrow(off);
  });
});
