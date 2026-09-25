/**
 * Symbol routing and shard assignment.
 *
 * Both matter for capacity rather than correctness of price: a symbol routed to
 * the wrong feed, or hashed inconsistently, spends one of the 50 slots per
 * Finnhub connection and returns nothing for it.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { detectCryptoVenueAndSymbol, routeSymbol, isStreamable } from '../lib/stream/symbols.ts';
import { shardForSymbol, hashSymbol, poolCapacity, SYMBOLS_PER_SHARD } from '../lib/stream/sharding.ts';

describe('routeSymbol — equities', () => {
  test('routes a bare US ticker to Finnhub', () => {
    assert.deepEqual(routeSymbol('AAPL'), { feed: 'finnhub', upstream: 'AAPL' });
  });

  test('uppercases on the way through', () => {
    assert.equal(routeSymbol('nvda').upstream, 'NVDA');
  });

  test('strips a US exchange prefix', () => {
    assert.deepEqual(routeSymbol('NASDAQ:MSFT'), { feed: 'finnhub', upstream: 'MSFT' });
  });

  test('keeps a share-class suffix', () => {
    assert.deepEqual(routeSymbol('BRK-B'), { feed: 'finnhub', upstream: 'BRK-B' });
  });
});

describe('routeSymbol — unsupported', () => {
  test('an exchange-suffixed international symbol has no free feed', () => {
    for (const s of ['AIR.PA', 'VOD.L', 'SAP.DE', '7203.T']) {
      assert.equal(routeSymbol(s).feed, 'none', s);
    }
  });

  test('a non-US exchange prefix has no free feed', () => {
    assert.equal(routeSymbol('LSE:VOD').feed, 'none');
  });

  test('indices and malformed input are rejected rather than guessed at', () => {
    for (const s of ['^GSPC', '', '   ', 'TOOLONGTICKER']) {
      assert.equal(routeSymbol(s).feed, 'none', JSON.stringify(s));
    }
  });
});

describe('routeSymbol — crypto', () => {
  test('routes a prefixed Binance pair', () => {
    assert.deepEqual(routeSymbol('BINANCE:BTCUSDT'), { feed: 'binance', upstream: 'BTCUSDT' });
  });

  test('normalises the USD spelling the charts use to Binance USDT', () => {
    assert.deepEqual(routeSymbol('BTCUSD'), { feed: 'binance', upstream: 'BTCUSDT' });
    assert.deepEqual(routeSymbol('ETHUSD'), { feed: 'binance', upstream: 'ETHUSDT' });
  });

  test('expands a bare coin ticker to its USDT pair', () => {
    assert.deepEqual(routeSymbol('BTC'), { feed: 'binance', upstream: 'BTCUSDT' });
  });

  test('leaves an existing USDT pair alone', () => {
    assert.equal(routeSymbol('SOLUSDT').upstream, 'SOLUSDT');
  });

  test('does not read a forex pair as crypto', () => {
    // The bug this guards: suffix-matching alone sends EURUSD to Binance as EURUSDT.
    assert.equal(routeSymbol('EURUSD').feed, 'none');
  });
});

describe('isStreamable', () => {
  test('agrees with routeSymbol', () => {
    assert.equal(isStreamable('AAPL'), true);
    assert.equal(isStreamable('BTCUSD'), true);
    assert.equal(isStreamable('AIR.PA'), false);
  });
});

describe('detectCryptoVenueAndSymbol', () => {
  test('uses direct market data only for adapters this engine actually supports', () => {
    assert.equal(detectCryptoVenueAndSymbol('OKX:BTCUSDT').supportsDirectMarketData, true);
    assert.equal(detectCryptoVenueAndSymbol('BYBIT:BTCUSDT').supportsDirectMarketData, true);
    assert.equal(detectCryptoVenueAndSymbol('BITGET:BTCUSDT').venue, 'bitget');
    assert.equal(detectCryptoVenueAndSymbol('BINANCE:BTCUSDT').symbol, 'BTC/USDT');
    assert.equal(detectCryptoVenueAndSymbol('KRAKEN:BTCUSD').supportsDirectMarketData, true);
    assert.equal(detectCryptoVenueAndSymbol('COINBASE:BTCUSD').supportsDirectMarketData, false);
    assert.equal(detectCryptoVenueAndSymbol('AAPL').supportsDirectMarketData, false);
  });
});

describe('sharding', () => {
  test('is stable across calls — a restart must not move a symbol', () => {
    assert.equal(hashSymbol('AAPL'), hashSymbol('AAPL'));
    assert.equal(shardForSymbol('AAPL', 3), shardForSymbol('AAPL', 3));
  });

  test('is case-insensitive, so one symbol cannot occupy two shards', () => {
    assert.equal(shardForSymbol('aapl', 3), shardForSymbol('AAPL', 3));
  });

  test('always lands inside the shard range', () => {
    const symbols = ['AAPL', 'NVDA', 'MSFT', 'TSLA', 'AMZN', 'GOOG', 'META', 'F', 'KO', 'JNJ'];
    for (const s of symbols) {
      for (const n of [1, 2, 3, 5]) {
        const shard = shardForSymbol(s, n);
        assert.ok(shard >= 0 && shard < n, `${s} → ${shard} outside 0..${n - 1}`);
      }
    }
  });

  test('reports -1 when no keys are configured, so the feature stays off', () => {
    assert.equal(shardForSymbol('AAPL', 0), -1);
    assert.equal(shardForSymbol('AAPL', -1), -1);
  });

  test('spreads a realistic symbol set across shards rather than piling up', () => {
    const symbols = Array.from({ length: 90 }, (_, i) => `SYM${i}`);
    const counts = [0, 0, 0];
    for (const s of symbols) counts[shardForSymbol(s, 3)]++;
    // Not asking for perfect balance — only that no shard is starved or swamped,
    // since a swamped shard hits the 50-symbol cap while others sit idle.
    for (const c of counts) assert.ok(c > 15, `uneven distribution: ${counts.join('/')}`);
  });

  test('capacity is keys times the per-connection cap', () => {
    assert.equal(poolCapacity(3), 3 * SYMBOLS_PER_SHARD);
    assert.equal(poolCapacity(0), 0);
  });
});
