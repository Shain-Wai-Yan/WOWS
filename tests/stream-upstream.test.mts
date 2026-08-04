/**
 * The upstream pool's wire behaviour, driven through a stubbed WebSocket.
 *
 * The invariant these exist to protect is a documented provider limit, not a
 * preference: **Binance allows 5 incoming messages per second on a connection,
 * disconnects one that exceeds it, and warns that repeatedly disconnected IPs
 * may be banned.** It also accepts many streams in a single frame's `params`
 * array, so there is never a reason to spend one message per symbol.
 *
 * Before this, a client subscribing to its symbols — index.ts does that in one
 * synchronous loop, up to MAX_SYMBOLS_PER_CLIENT of them — put a frame per
 * symbol on the wire at once, and every reconnect replayed the same burst.
 *
 * See https://github.com/binance/binance-spot-api-docs/blob/master/web-socket-streams.md
 */
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { UpstreamPool } from '../services/stream-worker/src/upstream.ts';

// ── stub ─────────────────────────────────────────────────────────────────────

class FakeWS {
  static instances: FakeWS[] = [];
  url: string;
  sent: string[] = [];
  private handlers = new Map<string, ((e: unknown) => void)[]>();

  constructor(url: string) {
    this.url = url;
    FakeWS.instances.push(this);
  }

  addEventListener(type: string, h: (e: unknown) => void) {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), h]);
  }

  send(frame: string) { this.sent.push(frame); }
  close() { this.fire('close'); }

  fire(type: string, event: unknown = {}) {
    for (const h of this.handlers.get(type) ?? []) h(event);
  }
}

const realWS = (globalThis as Record<string, unknown>).WebSocket;

beforeEach(() => {
  FakeWS.instances = [];
  (globalThis as Record<string, unknown>).WebSocket = FakeWS;
});

afterEach(() => {
  if (realWS === undefined) delete (globalThis as Record<string, unknown>).WebSocket;
  else (globalThis as Record<string, unknown>).WebSocket = realWS;
});

/** Lets the queued microtask flush run. */
const flush = () => new Promise((r) => setTimeout(r, 0));

/**
 * `UpstreamPool` builds one shard per key and then the Binance feed, and
 * `start()` connects them in that order — so with one key the sockets are
 * [finnhub#0, binance].
 */
function startedPool(keys = ['k1']) {
  const pool = new UpstreamPool(keys, () => {});
  pool.start();
  const finnhub = FakeWS.instances[0];
  const binance = FakeWS.instances[FakeWS.instances.length - 1];
  return { pool, finnhub, binance };
}

const parsed = (frames: string[]) => frames.map((f) => JSON.parse(f));

// ── tests ────────────────────────────────────────────────────────────────────

describe('UpstreamPool — Binance control-message batching', () => {
  test('many symbols subscribed in one tick cost exactly one frame', async () => {
    const { pool, binance } = startedPool();
    binance.fire('open');
    binance.sent = []; // the open replay of an empty set sends nothing; start clean

    // Mirrors index.ts: one client's symbol list, subscribed in a tight loop.
    const symbols = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT',
                     'ADAUSDT', 'DOGEUSDT', 'TRXUSDT', 'LINKUSDT', 'AVAXUSDT'];
    for (const s of symbols) pool.subscribe(s, 'binance');
    await flush();

    assert.equal(binance.sent.length, 1,
      '10 symbols must be one frame — one per symbol is twice Binance\'s 5/sec limit');

    const [frame] = parsed(binance.sent);
    assert.equal(frame.method, 'SUBSCRIBE');
    assert.deepEqual(frame.params, symbols.map((s) => `${s.toLowerCase()}@trade`));
  });

  test('a reconnect replays the whole set batched, not one frame per symbol', async () => {
    const { pool, binance } = startedPool();
    binance.fire('open');
    for (const s of ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']) pool.subscribe(s, 'binance');
    await flush();

    // The far end remembers nothing across a reconnect, so 'open' replays. That
    // replay is the burst most likely to be punished: it happens on every drop,
    // including the 24h one Binance guarantees.
    binance.sent = [];
    binance.fire('open');
    await flush();

    assert.equal(binance.sent.length, 1, 'the replay must be batched too');
    const [frame] = parsed(binance.sent);
    assert.equal(frame.params.length, 3);
  });

  test('a symbol subscribed and dropped in the same tick costs no frame at all', async () => {
    const { pool, binance } = startedPool();
    binance.fire('open');
    binance.sent = [];

    pool.subscribe('BTCUSDT', 'binance');
    pool.unsubscribe('BTCUSDT', 'binance');
    await flush();

    assert.equal(binance.sent.length, 0,
      'a client arriving and leaving inside one tick is a no-op upstream');
  });

  test('re-subscribing during a queued unsubscribe sends nothing, not a duplicate', async () => {
    const { pool, binance } = startedPool();
    binance.fire('open');
    pool.subscribe('BTCUSDT', 'binance');
    await flush();
    assert.equal(binance.sent.length, 1, 'sanity: the first subscribe went out');

    // The far end still holds the stream, since the unsubscribe never flushed.
    binance.sent = [];
    pool.unsubscribe('BTCUSDT', 'binance');
    pool.subscribe('BTCUSDT', 'binance');
    await flush();

    assert.equal(binance.sent.length, 0,
      're-subscribing a stream Binance still holds must not duplicate it');
  });

  test('unsubscribes are batched into one frame as well', async () => {
    const { pool, binance } = startedPool();
    binance.fire('open');
    const symbols = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'];
    for (const s of symbols) pool.subscribe(s, 'binance');
    await flush();

    binance.sent = [];
    for (const s of symbols) pool.unsubscribe(s, 'binance');
    await flush();

    assert.equal(binance.sent.length, 1);
    const [frame] = parsed(binance.sent);
    assert.equal(frame.method, 'UNSUBSCRIBE');
    assert.equal(frame.params.length, 3);
  });

  test('frames carry distinct ids', async () => {
    const { pool, binance } = startedPool();
    binance.fire('open');
    pool.subscribe('BTCUSDT', 'binance');
    await flush();
    pool.subscribe('ETHUSDT', 'binance');
    await flush();

    const ids = parsed(binance.sent).map((f) => f.id);
    assert.equal(new Set(ids).size, ids.length, 'ids must not repeat');
  });
});

describe('UpstreamPool — Binance stream cap', () => {
  test('refuses a symbol past the documented 1024-stream ceiling', async () => {
    const { pool } = startedPool();

    for (let i = 0; i < 1024; i++) {
      assert.equal(pool.subscribe(`SYM${i}USDT`, 'binance'), true, `symbol ${i} should fit`);
    }
    assert.equal(pool.subscribe('ONEMORETOOMANY', 'binance'), false,
      'past 1024 streams the connection would be dropped, so report no capacity');
  });

  test('a symbol already held is still accepted at the cap', async () => {
    const { pool } = startedPool();
    for (let i = 0; i < 1024; i++) pool.subscribe(`SYM${i}USDT`, 'binance');

    assert.equal(pool.subscribe('SYM0USDT', 'binance'), true,
      'an existing subscription must not start reporting itself as rejected');
  });

  test('health reports the remaining Binance capacity', async () => {
    const { pool } = startedPool();
    pool.subscribe('BTCUSDT', 'binance');

    const h = pool.health();
    assert.equal(h.binance.symbols, 1);
    assert.equal(h.binance.freeSlots, 1023);
  });
});

describe('UpstreamPool — Finnhub', () => {
  test('sends one frame per symbol, which is all its protocol allows', async () => {
    const { pool, finnhub } = startedPool();
    finnhub.fire('open');
    finnhub.sent = [];

    // Routed by hash, so ask for enough that at least a couple land on shard 0.
    for (const s of ['AAPL', 'NVDA', 'MSFT', 'TSLA']) pool.subscribe(s, 'finnhub');
    await flush();

    const frames = parsed(finnhub.sent);
    assert.equal(frames.length, 4, 'Finnhub carries exactly one symbol per frame');
    for (const f of frames) {
      assert.equal(f.type, 'subscribe');
      assert.equal(typeof f.symbol, 'string');
    }
  });

  test('still refuses a symbol once its shard is full', async () => {
    const { pool } = startedPool();
    // One key is 50 slots; hashing spreads these, so fill well past it.
    let refused = 0;
    for (let i = 0; i < 200; i++) {
      if (!pool.subscribe(`TICKER${i}`, 'finnhub')) refused++;
    }
    assert.ok(refused > 0, 'the 50-symbol cap must still be enforced');
  });
});

/**
 * Hashing distributes evenly on average but never exactly, so with several keys
 * one shard fills while others still have room, and stopping at the hashed
 * shard strands slots that were paid for. Measured for the symbols below:
 * TICKER0..149 land [52, 49, 49] across 3 shards, so the hash alone places 148
 * and refuses the last 2. Small, but it is capacity the keys were bought for,
 * and the shortfall's size is luck of the draw with the particular symbol set.
 */
describe('UpstreamPool — shard overflow across keys', () => {
  test('three keys really do hold 150 equity symbols', () => {
    const { pool } = startedPool(['k1', 'k2', 'k3']);

    let accepted = 0;
    for (let i = 0; i < 150; i++) {
      if (pool.subscribe(`TICKER${i}`, 'finnhub')) accepted++;
    }

    assert.equal(accepted, 150, 'every slot the keys pay for must be usable');
    assert.equal(pool.health().capacity.equitySlotsUsed, 150);
  });

  test('the 151st symbol is refused — overflow adds capacity, it does not invent it', () => {
    const { pool } = startedPool(['k1', 'k2', 'k3']);
    for (let i = 0; i < 150; i++) pool.subscribe(`TICKER${i}`, 'finnhub');

    assert.equal(pool.subscribe('ONEMORE', 'finnhub'), false);
  });

  test('unsubscribing frees the shard the symbol actually landed on', () => {
    // The regression this guards: unsubscribe used to re-derive the shard from
    // the hash. For an overflowed symbol that is the wrong connection, so the
    // real slot was never released and the pool leaked capacity permanently.
    const { pool } = startedPool(['k1', 'k2', 'k3']);
    for (let i = 0; i < 150; i++) pool.subscribe(`TICKER${i}`, 'finnhub');
    assert.equal(pool.subscribe('LATECOMER', 'finnhub'), false, 'sanity: full');

    for (let i = 0; i < 150; i++) pool.unsubscribe(`TICKER${i}`, 'finnhub');

    assert.equal(pool.health().capacity.equitySlotsUsed, 0,
      'every slot must come back, whichever shard ended up holding it');
    assert.equal(pool.subscribe('LATECOMER', 'finnhub'), true);
  });

  test('re-subscribing a held symbol keeps its existing shard and costs nothing', () => {
    const { pool } = startedPool(['k1', 'k2', 'k3']);
    pool.subscribe('AAPL', 'finnhub');
    const used = pool.health().capacity.equitySlotsUsed;

    assert.equal(pool.subscribe('AAPL', 'finnhub'), true);
    assert.equal(pool.health().capacity.equitySlotsUsed, used,
      'a repeat subscribe must not consume a second slot');
  });
});
