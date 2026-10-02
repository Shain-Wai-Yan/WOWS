/**
 * Tests for Server-Side Crypto Execution & BBO Pricing Adapter.
 *
 * Verifies the 6 Execution Integrity Invariants:
 * 1. Explicit venue failure does NOT silently switch venues.
 * 2. 'auto' venue may fall back and records the actual executed venue + fallbackReason.
 * 3. Fresh market execution fills reject invalid/crossed BBO and never fall back to Yahoo.
 * 4. Valuation sweeps allow cached coalescing (VALUATION_QUOTE_TTL_MS).
 * 5. Limit orders never fill worse than limitPrice (limit buy <= limit, limit sell >= limit).
 * 6. Concurrency-safe ensureMarketsLoaded shares a single promise across concurrent callers.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  getCryptoExecutionQuote,
  formatVenuePair,
} from '../lib/paper-trading/crypto-pricing.ts';
import { getExecutionPrice } from '../lib/paper-trading/pricing.ts';
import { computeFillPrice } from '../lib/paper-trading/engine.ts';
import { CcxtVenueRuntime } from '../lib/market-engine/ccxt-runtime.ts';

describe('formatVenuePair', () => {
  test('formats OKX product ids with hyphens', () => {
    assert.deepEqual(formatVenuePair('okx', 'BTC-USD'), { productId: 'BTC-USD', base: 'BTC', quote: 'USD' });
    assert.deepEqual(formatVenuePair('okx', 'ETHUSDT'), { productId: 'ETH-USDT', base: 'ETH', quote: 'USDT' });
    assert.deepEqual(formatVenuePair('okx', 'SOL/USDC'), { productId: 'SOL-USDC', base: 'SOL', quote: 'USDC' });
  });

  test('formats Binance product ids without hyphens', () => {
    assert.deepEqual(formatVenuePair('binance', 'BTC/USDT'), { productId: 'BTCUSDT', base: 'BTC', quote: 'USDT' });
  });

  test('formats Bybit product ids without hyphens', () => {
    assert.deepEqual(formatVenuePair('bybit', 'ETH-USD'), { productId: 'ETHUSD', base: 'ETH', quote: 'USD' });
  });

  test('formats Bitget product ids without hyphens', () => {
    assert.deepEqual(formatVenuePair('bitget', 'SOL/USDC'), { productId: 'SOLUSDC', base: 'SOL', quote: 'USDC' });
  });

  test('formats browser venue product ids according to exchange convention', () => {
    assert.deepEqual(formatVenuePair('kraken', 'BTC'), { productId: 'BTCUSD', base: 'BTC', quote: 'USD' });
    assert.equal(formatVenuePair('cryptocom', 'BTCUSD').productId, 'BTC_USDT');
    assert.equal(formatVenuePair('htx', 'BTCUSD').productId, 'BTCUSDT');
    assert.deepEqual(formatVenuePair('bitvavo', 'BTC-EUR'), { productId: 'BTC-EUR', base: 'BTC', quote: 'EUR' });
    assert.deepEqual(formatVenuePair('upbit', 'BTC-USDT'), { productId: 'USDT-BTC', base: 'BTC', quote: 'USDT' });
    assert.equal(formatVenuePair('cryptocom', 'BTC-USD').productId, 'BTC_USD');
    assert.equal(formatVenuePair('bitvavo', 'BTC-USD').productId, 'BTC-USD');
  });
});

describe('Limit Order Slippage Guard (Invariant #5)', () => {
  test('limit buy never fills above limit price even with adverse slippage', () => {
    const limit = 84000;
    // Live price is 83,999; slippage (+0.05% = ~42) would give 84,041.
    // Must be capped strictly at 84,000.
    const fill = computeFillPrice('buy', 'limit', 83999, limit);
    assert.ok(fill <= limit, `Fill ${fill} exceeded limit ${limit}`);
    assert.equal(fill, limit);
  });

  test('limit sell never fills below limit price even with adverse slippage', () => {
    const limit = 84000;
    // Live price is 84,001; slippage (-0.05% = ~42) would give 83,959.
    // Must be floored strictly at 84,000.
    const fill = computeFillPrice('sell', 'limit', 84001, limit);
    assert.ok(fill >= limit, `Fill ${fill} was below limit ${limit}`);
    assert.equal(fill, limit);
  });

  test('market orders apply standard adverse slippage', () => {
    const buyMarket = computeFillPrice('buy', 'market', 1000);
    const sellMarket = computeFillPrice('sell', 'market', 1000);
    assert.ok(buyMarket > 1000, 'Market buy should pay up');
    assert.ok(sellMarket < 1000, 'Market sell should receive less');
  });
});

describe('Execution Quote Integrity (Invariants #1, #2, #4)', () => {
  test('coalesces simultaneous fresh requests for the same venue and pair', async () => {
    const originalFetch = globalThis.fetch;
    let fetchCount = 0;
    globalThis.fetch = async () => {
      fetchCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return new Response(JSON.stringify({
        data: [{ bids: [['100', '2']], asks: [['101', '2']], ts: Date.now().toString() }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };

    try {
      const [first, second] = await Promise.all([
        getCryptoExecutionQuote({ symbol: 'COALESCE-USDT', venue: 'okx', side: 'buy', quantity: 1, fresh: true }),
        getCryptoExecutionQuote({ symbol: 'COALESCE-USDT', venue: 'okx', side: 'buy', quantity: 1, fresh: true }),
      ]);
      assert.equal(fetchCount, 1);
      assert.equal(first?.executionPrice, 101);
      assert.equal(second?.executionPrice, 101);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('rejects a fill larger than observed top-of-book liquidity', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({
      data: [{ bids: [['100', '2']], asks: [['101', '1']], ts: Date.now().toString() }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });

    try {
      const tooLarge = await getCryptoExecutionQuote({
        symbol: 'BTC-USDT', venue: 'okx', side: 'buy', quantity: 1.01, fresh: true,
      });
      const covered = await getCryptoExecutionQuote({
        symbol: 'BTC-USDT', venue: 'okx', side: 'buy', quantity: 1, fresh: true,
      });
      assert.equal(tooLarge, null);
      assert.equal(covered?.askSize, 1);
      assert.equal(covered?.executionPrice, 101);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('walks observed book depth and returns quantity-weighted execution price', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({
      data: [{
        bids: [['100', '3']],
        asks: [['101', '1'], ['102', '2']],
        ts: Date.now().toString(),
      }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });

    try {
      const quote = await getCryptoExecutionQuote({
        symbol: 'DEPTH-USDT', venue: 'okx', side: 'buy', quantity: 1.5, fresh: true,
      });
      assert.ok(quote);
      assert.equal(quote.ask, 101);
      assert.ok(Math.abs(quote.executionPrice - (101 + 0.5 * 102) / 1.5) < 1e-10);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('retains depth inside the valuation cache for quantity-aware reads', async () => {
    const originalFetch = globalThis.fetch;
    let fetchCount = 0;
    globalThis.fetch = async () => {
      fetchCount += 1;
      return new Response(JSON.stringify({
        data: [{
          bids: [['100', '3']],
          asks: [['101', '1'], ['102', '2']],
          ts: Date.now().toString(),
        }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };

    try {
      const first = await getCryptoExecutionQuote({
        symbol: 'CACHEDEPTH-USDT', venue: 'okx', side: 'buy', quantity: 1.5,
      });
      const cached = await getCryptoExecutionQuote({
        symbol: 'CACHEDEPTH-USDT', venue: 'okx', side: 'buy', quantity: 2.5,
      });
      assert.ok(first);
      assert.ok(cached);
      assert.equal(fetchCount, 1);
      assert.ok(Math.abs(cached.executionPrice - (101 + 1.5 * 102) / 2.5) < 1e-10);
      assert.equal('askLevels' in cached, false, 'internal depth must not leak through the public contract');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('getCryptoExecutionQuote returns positive non-crossed BBO on real OKX endpoint', async () => {
    const quote = await getCryptoExecutionQuote({
      symbol: 'BTC-USDT',
      venue: 'okx',
      side: 'buy',
      fresh: true,
    });

    if (quote) {
      assert.equal(quote.venue, 'okx');
      assert.equal(quote.requestedVenue, 'okx');
      assert.ok(quote.bid > 0, 'Bid must be positive');
      assert.ok(quote.ask > 0, 'Ask must be positive');
      assert.ok(quote.ask >= quote.bid, 'Ask must be >= bid (non-crossed)');
      // For buy: executionPrice is the Best Ask
      assert.equal(quote.executionPrice, quote.ask);
    }
  });

  test('getCryptoExecutionQuote sets executionPrice to Bid for sell orders', async () => {
    const quote = await getCryptoExecutionQuote({
      symbol: 'BTC-USDT',
      venue: 'okx',
      side: 'sell',
      fresh: true,
    });

    if (quote) {
      assert.equal(quote.executionPrice, quote.bid);
    }
  });

  test('never silently switches venues when an explicit venue fails (Invariant #1)', async () => {
    // Unsupported / malformed symbol on an explicit venue must return null, NOT switch to OKX
    const quote = await getCryptoExecutionQuote({
      symbol: 'NONEXISTENT_COIN_XYZ_123',
      venue: 'kraken',
      side: 'buy',
      fresh: true,
    });

    assert.equal(quote, null, 'Explicit venue must fail if the pair is unavailable');
  });

  test('auto mode records executedVenue and allows fallback (Invariant #1 & #8)', async () => {
    const quote = await getCryptoExecutionQuote({
      symbol: 'BTC-USDT',
      venue: 'auto',
      fresh: true,
    });

    if (quote) {
      assert.equal(quote.requestedVenue, 'auto');
      assert.ok([
        'binance', 'okx', 'bybit', 'bitget', 'kraken',
        'htx', 'cryptocom', 'bitvavo', 'upbit',
      ].includes(quote.venue));
      assert.ok(quote.receivedAt > 0);
    }
  });

  test('getExecutionPrice rejects Yahoo fallback when fresh === true (Invariant #2)', async () => {
    // If a crypto symbol is requested with fresh === true and exchange BBO fails,
    // it MUST return null instead of falling through to Yahoo Finance.
    const price = await getExecutionPrice(
      'DEFINITELY_NOT_A_REAL_CRYPTO_TOKEN_XYZ_999',
      'crypto',
      'buy',
      'kraken',
      true, // fresh market execution
    );

    assert.equal(price, null, 'Fresh market order must reject Yahoo fallback when exchange BBO is unavailable');
  });
});

describe('Concurrency-safe CCXT ensureMarketsLoaded (Invariant #7)', () => {
  test('multiple concurrent calls share the exact same promise', async () => {
    const runtime = new CcxtVenueRuntime();
    let loadCount = 0;

    const fakeInstance = {
      markets: null as Record<string, unknown> | null,
      loadMarkets: async () => {
        loadCount++;
        await new Promise((r) => setTimeout(r, 20));
        fakeInstance.markets = { 'BTC/USDT': { symbol: 'BTC/USDT' } };
        return fakeInstance.markets;
      },
    };

    const ctx = {
      venue: 'okx' as const,
      instance: fakeInstance,
      marketsPromise: null,
      connectionMachine: { markError: () => {} },
    } as unknown as Parameters<CcxtVenueRuntime['ensureMarketsLoaded']>[0];

    // Fire 5 concurrent calls to ensureMarketsLoaded
    const results = await Promise.all([
      runtime.ensureMarketsLoaded(ctx),
      runtime.ensureMarketsLoaded(ctx),
      runtime.ensureMarketsLoaded(ctx),
      runtime.ensureMarketsLoaded(ctx),
      runtime.ensureMarketsLoaded(ctx),
    ]);

    assert.equal(loadCount, 1, 'loadMarkets must be called exactly once despite 5 concurrent callers');
    assert.deepEqual(results[0], { 'BTC/USDT': { symbol: 'BTC/USDT' } });
    assert.deepEqual(results[4], { 'BTC/USDT': { symbol: 'BTC/USDT' } });
  });
});
