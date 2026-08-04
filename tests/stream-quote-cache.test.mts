/**
 * The worker's server-side price cache — what `/quote` answers from, and what
 * lib/paper-trading/pricing.ts's fast path ultimately depends on. The one
 * invariant that matters: a stale or unknown symbol must come back as a clean
 * miss, never a wrong number — the caller treats a miss as "ask Yahoo instead,"
 * so a false hit would mean trading on a stale price instead of just being
 * slower.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { QuoteCache } from '../services/stream-worker/src/quote-cache.ts';

const tick = (symbol: string, price: number, timeMs: number) => ({ symbol, price, timeMs });

describe('QuoteCache', () => {
  test('returns null for a symbol it has never seen', () => {
    const cache = new QuoteCache();
    assert.equal(cache.get('AAPL', Date.now(), 30_000), null);
  });

  test('returns a fresh tick', () => {
    const cache = new QuoteCache();
    cache.record(tick('AAPL', 200, 1_000));
    assert.deepEqual(cache.get('AAPL', 1_500, 30_000), tick('AAPL', 200, 1_000));
  });

  test('omits a tick older than maxAgeMs', () => {
    const cache = new QuoteCache();
    cache.record(tick('AAPL', 200, 0));
    assert.equal(cache.get('AAPL', 30_001, 30_000), null);
  });

  test('is inclusive at exactly maxAgeMs', () => {
    const cache = new QuoteCache();
    cache.record(tick('AAPL', 200, 0));
    assert.notEqual(cache.get('AAPL', 30_000, 30_000), null, 'exactly at the boundary must still be a hit');
  });

  test('a later tick replaces an earlier one for the same symbol', () => {
    const cache = new QuoteCache();
    cache.record(tick('AAPL', 200, 1_000));
    cache.record(tick('AAPL', 205, 2_000));
    assert.equal(cache.get('AAPL', 2_000, 30_000)?.price, 205);
  });

  test('an out-of-order (older) tick still overwrites — last write wins', () => {
    // The worker forwards ticks as they arrive; it does not reorder them. A
    // provider-side reordering is rare enough, and the staleness window short
    // enough, that "last write wins" is an acceptable simplification here —
    // this test documents that choice rather than treating it as a bug.
    const cache = new QuoteCache();
    cache.record(tick('AAPL', 205, 2_000));
    cache.record(tick('AAPL', 200, 1_000));
    assert.equal(cache.get('AAPL', 2_000, 30_000)?.price, 200);
  });

  test('symbols are independent', () => {
    const cache = new QuoteCache();
    cache.record(tick('AAPL', 200, 1_000));
    assert.equal(cache.get('NVDA', 1_000, 30_000), null);
  });

  test('size reflects distinct symbols recorded, not tick count', () => {
    const cache = new QuoteCache();
    cache.record(tick('AAPL', 200, 0));
    cache.record(tick('AAPL', 201, 1));
    cache.record(tick('NVDA', 900, 0));
    assert.equal(cache.size, 2);
  });
});
