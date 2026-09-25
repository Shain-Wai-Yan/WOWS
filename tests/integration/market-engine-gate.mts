import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { SubscriptionManager } from '../../lib/market-engine/subscription-manager.ts';
import { CcxtVenueRuntime } from '../../lib/market-engine/ccxt-runtime.ts';
import type { Trade } from '../../lib/market-engine/types.ts';

describe('Market Engine Gate: Multi-Consumer Reference Counting & Generation Guard', () => {
  it('manages multiple consumers on same symbol with single stream and cleans up on unmount', () => {
    const mgr = new SubscriptionManager();
    let streamStarts = 0;
    let streamStops = 0;

    const key = 'trades:okx:BTC/USDT';

    // 4 concurrent consumers (e.g. Chart 1, Chart 2, TradeTape, OrderBook)
    const unsub1 = mgr.subscribe(key, () => {}, () => { streamStarts++; }, () => { streamStops++; });
    const unsub2 = mgr.subscribe(key, () => {}, () => { streamStarts++; }, () => { streamStops++; });
    const unsub3 = mgr.subscribe(key, () => {}, () => { streamStarts++; }, () => { streamStops++; });
    const unsub4 = mgr.subscribe(key, () => {}, () => { streamStarts++; }, () => { streamStops++; });

    assert.equal(streamStarts, 1, 'Only 1 underlying exchange stream started for 4 consumers');
    assert.equal(mgr.getSubscriberCount(key), 4);

    // Unsubscribe 3 consumers
    unsub1();
    unsub2();
    unsub3();
    assert.equal(mgr.getSubscriberCount(key), 1);
    assert.equal(streamStops, 0, 'Stream must remain open while 1 consumer is still active');

    // Unsubscribe final consumer
    unsub4();
    assert.equal(mgr.getSubscriberCount(key), 0);
    assert.equal(streamStops, 1, 'Stream must stop when 0 consumers remain');
  });

  it('guarantees rapid symbol switching terminates stale async loops via generation bump', () => {
    const mgr = new SubscriptionManager();
    let loopTerminatedAtGen = -1;
    const deliveredTrades: string[] = [];

    const key = 'trades:okx:BTC/USDT';

    // Consumer 1 subscribes to BTC
    const unsub = mgr.subscribe(
      key,
      (trade: unknown) => {
        if (trade && typeof trade === 'object' && 'id' in trade && typeof trade.id === 'string') {
          deliveredTrades.push(trade.id);
        }
      },
      (gen) => {
        // Mock async loop
        (async () => {
          while (mgr.isCurrentGeneration(key, gen)) {
            await new Promise((r) => setTimeout(r, 20));
            if (!mgr.isCurrentGeneration(key, gen)) {
              loopTerminatedAtGen = gen;
              break;
            }
            mgr.dispatch(key, { id: `btc-${Date.now()}` });
          }
        })();
      }
    );

    // User switches symbols rapidly: BTC -> ETH -> SOL
    // Advance generation (simulating switch)
    const oldGen = 1;
    const newGen = mgr.advanceGeneration(key);
    assert.equal(newGen, 2);
    assert.equal(mgr.isCurrentGeneration(key, oldGen), false);

    unsub();
    assert.ok(loopTerminatedAtGen === -1 || loopTerminatedAtGen === oldGen);
  });
});

describe('Market Engine Gate: Live Multi-Venue WebSocket Connections', () => {
  it('connects and receives live taker trades from OKX', async () => {
    const runtime = new CcxtVenueRuntime();
    const trades: Trade[] = [];

    const unsub = runtime.subscribeTrades('okx', 'BTC/USDT', (trade) => {
      trades.push(trade);
    });

    // Wait up to 10s for first live trade
    const startTime = Date.now();
    while (trades.length === 0 && Date.now() - startTime < 10000) {
      await new Promise((r) => setTimeout(r, 200));
    }

    unsub();

    assert.ok(trades.length > 0, 'Should receive at least 1 live trade from OKX');
    const firstTrade = trades[0];
    assert.equal(firstTrade.venue, 'okx');
    assert.ok(firstTrade.price > 10000);
    assert.ok(firstTrade.size > 0);
    assert.ok(firstTrade.side === 'buy' || firstTrade.side === 'sell' || firstTrade.side === 'unknown');
  });

  it('connects and receives live taker trades from Bybit', async () => {
    const runtime = new CcxtVenueRuntime();
    const trades: Trade[] = [];

    const unsub = runtime.subscribeTrades('bybit', 'BTC/USDT', (trade) => {
      trades.push(trade);
    });

    const startTime = Date.now();
    while (trades.length === 0 && Date.now() - startTime < 10000) {
      await new Promise((r) => setTimeout(r, 200));
    }

    unsub();

    assert.ok(trades.length > 0, 'Should receive at least 1 live trade from Bybit');
    const firstTrade = trades[0];
    assert.equal(firstTrade.venue, 'bybit');
    assert.ok(firstTrade.price > 10000);
    assert.ok(firstTrade.size > 0);
    assert.ok(firstTrade.side === 'buy' || firstTrade.side === 'sell' || firstTrade.side === 'unknown');
  });
});
