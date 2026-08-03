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
  emit(type: string, data: unknown): void;
  fail(): void;
}

let opened: StubSource[] = [];

class FakeEventSource {
  url: string;
  closed = false;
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

  close() { this.closed = true; }

  emit(type: string, data: unknown) {
    for (const h of this.handlers.get(type) ?? []) h({ data: JSON.stringify(data) });
  }

  fail() {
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

    current().emit('tick', { symbol: 'AAPL', price: 101, timeMs: 1 });
    assert.deepEqual(apple, [101]);
    assert.deepEqual(nvidia, []);
  });

  test('delivers to every listener on a shared symbol', async () => {
    const seen: string[] = [];
    source.subscribe('AAPL', () => seen.push('chart1'));
    source.subscribe('AAPL', () => seen.push('chart2'));
    await settle();

    current().emit('tick', { symbol: 'AAPL', price: 101, timeMs: 1 });
    assert.deepEqual(seen.sort(), ['chart1', 'chart2']);
  });

  test('one throwing listener does not starve the others', async () => {
    const seen: string[] = [];
    source.subscribe('AAPL', () => { throw new Error('boom'); });
    source.subscribe('AAPL', () => seen.push('ok'));
    await settle();

    current().emit('tick', { symbol: 'AAPL', price: 101, timeMs: 1 });
    assert.deepEqual(seen, ['ok']);
  });

  test('ignores a tick for a symbol nobody is watching', async () => {
    const seen: number[] = [];
    source.subscribe('AAPL', (t) => seen.push(t.price));
    await settle();

    current().emit('tick', { symbol: 'TSLA', price: 5, timeMs: 1 });
    assert.deepEqual(seen, []);
  });

  test('survives a malformed frame', async () => {
    const seen: number[] = [];
    source.subscribe('AAPL', (t) => seen.push(t.price));
    await settle();

    for (const h of ['tick']) {
      // Emit raw invalid JSON through the same path a real frame takes.
      const es = current() as unknown as { emit(t: string, d: unknown): void };
      assert.doesNotThrow(() => es.emit(h, undefined));
    }
    current().emit('tick', { symbol: 'AAPL', price: 7, timeMs: 1 });
    assert.deepEqual(seen, [7], 'a bad frame must not break the stream');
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

    current().emit('tick', { symbol: 'BTCUSDT', price: 64000, timeMs: 1 });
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

    current().fail();
    assert.equal(states[states.length - 1], false);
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
