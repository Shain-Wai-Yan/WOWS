import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { SubscriptionManager } from '../lib/market-engine/subscription-manager.ts';
import { ConnectionStateMachine } from '../lib/market-engine/connection-state.ts';
import { resolveMarketSymbol, formatNormalizedSymbol } from '../lib/market-engine/market-resolver.ts';
import { TradeCandleAggregator, buildCandleChannelKey } from '../lib/market-engine/ccxt-runtime.ts';
import { TradeStore } from '../lib/market-engine/trade-store.ts';
import {
  CRYPTO_VENUES,
  SUPPORTED_CRYPTO_VENUES,
  isBrowserMarketDataRestricted,
  type Trade,
} from '../lib/market-engine/types.ts';
import { LiveExchangeRegistry, LiveTradingUnavailableError } from '../lib/trading/exchange-adapter.ts';

describe('Market Engine: Phase 1 venue registry', () => {
  it('defines 9 browser-supported venues without enabling live execution', () => {
    assert.deepEqual(SUPPORTED_CRYPTO_VENUES, [
      'binance', 'okx', 'bybit', 'bitget', 'kraken', 'htx', 'cryptocom', 'bitvavo', 'upbit',
    ]);
    for (const venue of SUPPORTED_CRYPTO_VENUES) {
      assert.equal(CRYPTO_VENUES[venue].id, venue);
      assert.equal(CRYPTO_VENUES[venue].liveExecution, false);
      assert.equal(CRYPTO_VENUES[venue].browserMarketData, true);
      assert.equal(isBrowserMarketDataRestricted(venue), false);
    }
  });

  it('fails closed when no privileged live adapter is registered', () => {
    const registry = new LiveExchangeRegistry();
    assert.equal(registry.has('binance'), false);
    assert.throws(() => registry.get('binance'), LiveTradingUnavailableError);
  });
});

describe('Market Engine: SubscriptionManager', () => {
  it('manages reference counting and lifecycle callbacks', () => {
    const mgr = new SubscriptionManager();
    let streamStarted = 0;
    let streamStopped = 0;
    let received1: unknown = null;
    let received2: unknown = null;

    const unsub1 = mgr.subscribe(
      'trades:binance:BTC/USDT',
      (data) => { received1 = data; },
      () => { streamStarted++; },
      () => { streamStopped++; }
    );

    assert.equal(streamStarted, 1, 'First subscriber should start stream');
    assert.equal(mgr.getSubscriberCount('trades:binance:BTC/USDT'), 1);

    const unsub2 = mgr.subscribe(
      'trades:binance:BTC/USDT',
      (data) => { received2 = data; },
      () => { streamStarted++; },
      () => { streamStopped++; }
    );

    assert.equal(streamStarted, 1, 'Second subscriber should reuse existing stream');
    assert.equal(mgr.getSubscriberCount('trades:binance:BTC/USDT'), 2);

    // Dispatch event
    mgr.dispatch('trades:binance:BTC/USDT', { id: 't1', price: 95000 });
    assert.deepEqual(received1, { id: 't1', price: 95000 });
    assert.deepEqual(received2, { id: 't1', price: 95000 });

    // First unsubscribe
    unsub1();
    assert.equal(mgr.getSubscriberCount('trades:binance:BTC/USDT'), 1);
    assert.equal(streamStopped, 0, 'Stream should remain active while 1 subscriber exists');

    // Second unsubscribe
    unsub2();
    assert.equal(mgr.getSubscriberCount('trades:binance:BTC/USDT'), 0);
    assert.equal(streamStopped, 1, 'Stream should stop when last subscriber leaves');
  });

  it('handles generation invalidation correctly', () => {
    const mgr = new SubscriptionManager();
    let capturedGen = -1;

    mgr.subscribe(
      'trades:okx:ETH/USDT',
      () => {},
      (gen) => { capturedGen = gen; }
    );

    assert.ok(capturedGen > 0);
    assert.equal(mgr.isCurrentGeneration('trades:okx:ETH/USDT', capturedGen), true);

    const nextGen = mgr.advanceGeneration('trades:okx:ETH/USDT');
    assert.equal(mgr.isCurrentGeneration('trades:okx:ETH/USDT', capturedGen), false, 'Old generation should be invalid');
    assert.equal(mgr.isCurrentGeneration('trades:okx:ETH/USDT', nextGen), true, 'New generation should be valid');
  });

  it('makes release functions idempotent so one component cannot drop another subscriber', () => {
    const mgr = new SubscriptionManager();
    let stopped = 0;
    const releaseFirst = mgr.subscribe('ticker:okx:BTC/USDT', () => {}, undefined, () => { stopped++; });
    const releaseSecond = mgr.subscribe('ticker:okx:BTC/USDT', () => {});

    releaseFirst();
    releaseFirst();
    assert.equal(mgr.getSubscriberCount('ticker:okx:BTC/USDT'), 1);
    assert.equal(stopped, 0);

    releaseSecond();
    releaseSecond();
    assert.equal(mgr.getSubscriberCount('ticker:okx:BTC/USDT'), 0);
    assert.equal(stopped, 1);
  });
});

describe('Market Engine: ConnectionStateMachine', () => {
  it('manages transitions and computes backoff with jitter', () => {
    const sm = new ConnectionStateMachine('okx');
    assert.equal(sm.getState(), 'disconnected');

    sm.transition('connecting');
    assert.equal(sm.getState(), 'connecting');

    sm.markDataReceived();
    assert.equal(sm.getState(), 'connected');

    const backoff1 = sm.computeBackoffMs();
    assert.ok(backoff1 >= 500 && backoff1 <= 3000);

    sm.markError(new Error('Network drop'));
    assert.equal(sm.getState(), 'reconnecting');

    sm.dispose();
  });
});

describe('Market Engine: Market Resolver', () => {
  it('resolves symbols consistently across venues', () => {
    assert.equal(resolveMarketSymbol('binance', 'BTC/USDT'), 'BTC/USDT');
    assert.equal(resolveMarketSymbol('binance', 'BTCUSDT'), 'BTC/USDT');
    assert.equal(resolveMarketSymbol('okx', 'BTC/USD'), 'BTC/USDT');
    assert.equal(resolveMarketSymbol('bybit', 'BTC/USD'), 'BTC/USDT');
    assert.equal(resolveMarketSymbol('bitget', 'BTC/USD'), 'BTC/USDT');

    // Stablecoin resolution
    assert.equal(resolveMarketSymbol('binance', 'USDC'), 'USDC/USDT');
    assert.equal(resolveMarketSymbol('okx', 'USDC'), 'USDC/USDT');
    assert.equal(resolveMarketSymbol('bybit', 'USDC'), 'USDC/USDT');
    assert.equal(resolveMarketSymbol('bitget', 'USDC'), 'USDC/USDT');

    assert.equal(formatNormalizedSymbol('BTC/USDT'), 'BTC/USDT');
    assert.equal(formatNormalizedSymbol('BTC-USD'), 'BTC/USD');
    assert.equal(formatNormalizedSymbol('USDC'), 'USDC/USDT');
    assert.equal(formatNormalizedSymbol('USDT'), 'USDT/USD');
    assert.equal(formatNormalizedSymbol('USDCUSDT'), 'USDC/USDT');
  });
});

describe('Market Engine: TradeCandleAggregator', () => {
  it('isolates candle streams by timeframe', () => {
    assert.notEqual(
      buildCandleChannelKey('okx', 'BTC/USDT', '1m'),
      buildCandleChannelKey('okx', 'BTC/USDT', '5m'),
    );
  });

  it('synthesizes accurate OHLCV bars from trade prints', () => {
    const agg = new TradeCandleAggregator('1m');
    const baseTs = 1710000000000; // Even minute

    // Trade 1 (Open)
    const r1 = agg.pushTrade({ price: 100, size: 2, timestamp: baseTs + 1000 });
    assert.ok(r1);
    assert.equal(r1.closed, null);
    assert.equal(r1.forming.open, 100);
    assert.equal(r1.forming.high, 100);
    assert.equal(r1.forming.low, 100);
    assert.equal(r1.forming.close, 100);
    assert.equal(r1.forming.volume, 2);

    // Trade 2 (New High)
    const r2 = agg.pushTrade({ price: 105, size: 1.5, timestamp: baseTs + 5000 });
    assert.ok(r2);
    assert.equal(r2.forming.high, 105);
    assert.equal(r2.forming.low, 100);
    assert.equal(r2.forming.close, 105);
    assert.equal(r2.forming.volume, 3.5);

    // Trade 3 (New Low)
    const r3 = agg.pushTrade({ price: 98, size: 0.5, timestamp: baseTs + 20000 });
    assert.ok(r3);
    assert.equal(r3.forming.high, 105);
    assert.equal(r3.forming.low, 98);
    assert.equal(r3.forming.close, 98);
    assert.equal(r3.forming.volume, 4.0);

    // Trade 4 (Next minute rollover: closes previous bar)
    const nextMinuteTs = baseTs + 61000;
    const r4 = agg.pushTrade({ price: 102, size: 1, timestamp: nextMinuteTs });
    assert.ok(r4);
    assert.ok(r4.closed, 'Previous bar must be closed on rollover');
    assert.equal(r4.closed.open, 100);
    assert.equal(r4.closed.high, 105);
    assert.equal(r4.closed.low, 98);
    assert.equal(r4.closed.close, 98);
    assert.equal(r4.closed.volume, 4.0);

    // Forming bar is the new minute
    assert.equal(r4.forming.open, 102);
    assert.equal(r4.forming.volume, 1);
  });
});

describe('Market Engine: TradeStore', () => {
  it('dispatches Tier 1 immediately and enforces single 50ms batching for Tier 3', async () => {
    const mockAdapter = {
      subscribeTrades: () => () => {},
    } as unknown as Parameters<typeof TradeStore.prototype.constructor>[0];
    const store = new TradeStore(mockAdapter);
    const rawDispatches: Trade[] = [];
    const tapeSnapshots: (readonly Trade[])[] = [];

    const dummyTrade1: Trade = {
      id: 't-1',
      venue: 'okx',
      symbol: 'BTC/USDT',
      base: 'BTC',
      quote: 'USDT',
      price: 85000,
      size: 0.1,
      notional: 8500,
      notionalCurrency: 'USDT',
      side: 'buy',
      timestamp: Date.now(),
    };

    const dummyTrade2: Trade = {
      id: 't-2',
      venue: 'okx',
      symbol: 'BTC/USDT',
      base: 'BTC',
      quote: 'USDT',
      price: 85010,
      size: 0.2,
      notional: 17002,
      notionalCurrency: 'USDT',
      side: 'sell',
      timestamp: Date.now(),
    };

    const unsubRaw = store.subscribeRawTrades('okx', 'BTC/USDT', (t) => {
      rawDispatches.push(t);
    });

    const unsubTape = store.subscribeTapeSnapshot('okx', 'BTC/USDT', (trades) => {
      tapeSnapshots.push(trades);
    });

    // Directly test internal handler via typed reflection helper
    type InternalTradeStore = {
      handleIncomingTrade: (channel: unknown, trade: Trade) => void;
      getOrCreateChannel: (venue: string, symbol: string) => unknown;
    };
    const internalStore = store as unknown as InternalTradeStore;
    internalStore.handleIncomingTrade(internalStore.getOrCreateChannel('okx', 'BTC/USDT'), dummyTrade1);
    internalStore.handleIncomingTrade(internalStore.getOrCreateChannel('okx', 'BTC/USDT'), dummyTrade2);

    // Tier 1 must receive BOTH trades immediately and synchronously (0 ms latency)
    assert.equal(rawDispatches.length, 2);
    assert.equal(rawDispatches[0].id, 't-1');
    assert.equal(rawDispatches[1].id, 't-2');

    // Wait for the 50ms batch timer to flush Tier 3
    await new Promise((resolve) => setTimeout(resolve, 80));

    assert.ok(tapeSnapshots.length >= 1, 'Tier 3 should receive 50ms snapshot');
    const latestSnapshot = tapeSnapshots[tapeSnapshots.length - 1];
    assert.equal(latestSnapshot.length, 2);
    assert.equal(latestSnapshot[0].id, 't-2', 'Newest trade first');
    assert.equal(latestSnapshot[1].id, 't-1');

    unsubRaw();
    unsubTape();
  });
});
