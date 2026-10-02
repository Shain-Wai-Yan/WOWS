import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VenueQuoteStore,
} from '../lib/market-engine/venue-quote-store.ts';
import { OrderBookStore } from '../lib/market-engine/orderbook-store.ts';
import { StablecoinFxCache, stablecoinFxCache } from '../lib/market-engine/fx-cache.ts';
import type { OrderBook } from '../lib/market-engine/types.ts';

test('VenueQuoteStore: calculates BPS, Best Bid, Best Ask, and Tightest Spread independently', () => {
  stablecoinFxCache.setRate('USDT', 1);
  const store = new VenueQuoteStore('BTC/USDT');

  // Push quotes where:
  // OKX has highest bid (100.02)
  // Bybit has lowest ask (100.01) and tightest spread (2 bps)
  // Binance has mid quotes (100.00 / 100.04)
  store.pushQuote('binance', { bid: 100.00, ask: 100.04, quoteCurrency: 'USDT' });
  store.pushQuote('okx', { bid: 100.02, ask: 100.08, quoteCurrency: 'USDT' });
  store.pushQuote('bybit', { bid: 99.99, ask: 100.01, quoteCurrency: 'USDT' });

  const snap = store.getSnapshot();

  assert.equal(snap.bestBidVenue, 'okx', 'OKX has the highest bid');
  assert.equal(snap.bestAskVenue, 'bybit', 'Bybit has the lowest ask');
  assert.equal(snap.tightestSpreadVenue, 'bybit', 'Bybit has the tightest spread');

  // Check BPS formula: spread = 0.02, mid = 100.00, bps = (0.02 / 100.00) * 10000 = 2.0
  const bybitQuote = snap.quotes.bybit;
  assert.ok(bybitQuote);
  assert.equal(bybitQuote.spread, 0.02);
  assert.equal(bybitQuote.bps, 2.0);

  store.destroy();
});

test('VenueQuoteStore: never compares raw prices when quote FX is unavailable', () => {
  const store = new VenueQuoteStore('BTC/USDT');
  store.pushQuote('binance', { bid: 100, ask: 101, quoteCurrency: 'USDT' });
  store.pushQuote('bitget', { bid: 200, ask: 201, quoteCurrency: 'UNOBSERVED' });

  const snap = store.getSnapshot();
  assert.equal(snap.quotes.bitget?.normalizedBid, undefined);
  assert.equal(snap.bestBidVenue, 'binance');
  assert.equal(snap.bestAskVenue, 'binance');
  store.destroy();
});

test('VenueQuoteStore: compares EUR and USDT venues only after USD normalization', () => {
  stablecoinFxCache.setRate('USDT', 1);
  stablecoinFxCache.setRate('EUR', 1.14);
  const store = new VenueQuoteStore('BTC/USDT');

  // The EUR number is much lower in native units, but more expensive in USD.
  store.pushQuote('bitvavo', { bid: 74_379, ask: 74_380, quoteCurrency: 'EUR' });
  store.pushQuote('okx', { bid: 84_579, ask: 84_580, quoteCurrency: 'USDT' });

  const snap = store.getSnapshot();
  assert.equal(snap.quotes.bitvavo?.normalizedAsk, 84_793.2);
  assert.equal(snap.bestAskVenue, 'okx', 'Bitvavo must not win from its lower raw EUR number');
  assert.equal(snap.bestBidVenue, 'bitvavo', 'The normalized EUR bid is the richer sell price');
  store.destroy();
});

test('VenueQuoteStore: excludes stale quotes from Best calculations', async () => {
  const store = new VenueQuoteStore('BTC/USDT');

  // Binance is fresh
  store.pushQuote('binance', { bid: 100.00, ask: 100.05, quoteCurrency: 'USDT' });

  // OKX had a very high bid, but received 4 seconds ago (stale > QUOTE_STALE_MS)
  const staleTime = Date.now() - 4000;
  // Inject raw quote with old timestamp
  type InternalVenueQuoteStore = {
    rawQuotes: Map<string, {
      base: string;
      quote: string;
      bid: number;
      ask: number;
      exchangeTimestamp: number;
      receivedAt: number;
    }>;
  };
  (store as unknown as InternalVenueQuoteStore).rawQuotes.set('okx', {
    base: 'BTC',
    quote: 'USDT',
    bid: 105.00,
    ask: 105.05,
    exchangeTimestamp: staleTime,
    receivedAt: staleTime,
  });

  const snap = store.getSnapshot();

  // OKX should be marked stale and NOT win best bid despite higher price
  assert.equal(snap.quotes.okx?.freshness, 'stale');
  assert.equal(snap.bestBidVenue, 'binance', 'Stale OKX quote must be excluded from best bid');

  store.destroy();
});

test('VenueQuoteStore: aging quotes remain eligible until the stale cutoff', () => {
  stablecoinFxCache.setRate('USDT', 1);
  const store = new VenueQuoteStore('BTC/USDT');
  const agingTime = Date.now() - 2000;
  type InternalVenueQuoteStore = {
    rawQuotes: Map<string, {
      base: string;
      quote: string;
      bid: number;
      ask: number;
      exchangeTimestamp: number;
      receivedAt: number;
    }>;
  };
  (store as unknown as InternalVenueQuoteStore).rawQuotes.set('okx', {
    base: 'BTC', quote: 'USDT', bid: 105, ask: 106,
    exchangeTimestamp: agingTime, receivedAt: agingTime,
  });

  const snap = store.getSnapshot();
  assert.equal(snap.quotes.okx?.freshness, 'aging');
  assert.equal(snap.bestBidVenue, 'okx');
  assert.equal(snap.bestAskVenue, 'okx');
  store.destroy();
});

test('VenueQuoteStore: fault isolation - one venue missing or cleared does not break ladder', () => {
  const store = new VenueQuoteStore('BTC/USDT');

  store.pushQuote('binance', { bid: 50000, ask: 50001 });
  store.pushQuote('okx', { bid: 50000.5, ask: 50001.5 });

  let snap = store.getSnapshot();
  assert.ok(snap.quotes.binance);
  assert.ok(snap.quotes.okx);
  assert.equal(snap.quotes.bybit, null, 'Bybit offline should not crash snapshot');

  // Clear Binance (simulating error/disconnect)
  store.clearVenue('binance');
  snap = store.getSnapshot();
  assert.equal(snap.quotes.binance, null);
  assert.ok(snap.quotes.okx);
  assert.equal(snap.bestBidVenue, 'okx');

  store.destroy();
});

test('StablecoinFxCache: normalizes USDT to USD correctly', () => {
  const cache = new StablecoinFxCache();
  cache.setRate('USDT', 0.9995);

  const normalized = cache.normalizePriceToUsd(100_000, 'USDT');
  assert.equal(normalized, 99_950);

  // Stale check
  cache.setRate('USDT', 0.9995, Date.now() - 70_000); // 70s ago (> 60s)
  assert.equal(cache.isStale('USDT'), true);
  assert.equal(cache.normalizePriceToUsd(100_000, 'USDT'), null, 'Stale FX rate returns null');
});

test('StablecoinFxCache: deduplicates concurrent provider refreshes', async () => {
  let calls = 0;
  const cache = new StablecoinFxCache({
    async getRate() {
      calls++;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { rate: 0.9997, timestamp: Date.now() };
    },
  });

  const rates = await Promise.all([
    cache.refreshRate('USDT'),
    cache.refreshRate('usdt'),
    cache.refreshRate('USDT'),
  ]);
  assert.deepEqual(rates, [0.9997, 0.9997, 0.9997]);
  assert.equal(calls, 1);
});

test('OrderBookStore: computes outward cumulative liquidity, inverted asks, and resting imbalance', () => {
  const store = new OrderBookStore('okx', 'BTC/USDT', 3);

  const rawBook: OrderBook = {
    venue: 'okx',
    symbol: 'BTC/USDT',
    bids: [
      [85500, 0.7],  // highest bid (closest to spread)
      [85490, 2.4],  // next bid
      [85480, 0.9],  // lowest bid
    ],
    asks: [
      [85510, 0.8],  // lowest ask (closest to spread)
      [85520, 1.2],  // next ask
      [85530, 0.45], // highest ask
    ],
    timestamp: Date.now(),
  };

  store.pushBook(rawBook);
  const snap = store.getSnapshot();
  assert.ok(snap);

  // 1. Asks visual order: highest ask at top, lowest ask touching spread
  assert.equal(snap.asks.length, 3);
  assert.equal(snap.asks[0].price, 85530, 'Highest ask at top of display');
  assert.equal(snap.asks[2].price, 85510, 'Lowest ask at bottom touching spread');

  // 2. Cumulative liquidity calculated outward from spread:
  // Lowest ask (85510): cum = 0.8
  // Next ask (85520): cum = 0.8 + 1.2 = 2.0
  // Highest ask (85530): cum = 2.0 + 0.45 = 2.45
  assert.equal(snap.asks[2].cumulative, 0.8, 'Lowest ask has base cumulative');
  assert.equal(snap.asks[1].cumulative, 2.0);
  assert.equal(snap.asks[0].cumulative, 2.45, 'Highest ask has total cumulative liquidity');

  // 3. Bids visual order: highest bid at top touching spread
  assert.equal(snap.bids[0].price, 85500, 'Highest bid at top touching spread');
  assert.equal(snap.bids[2].price, 85480, 'Lowest bid at bottom');

  // Bids cumulative:
  // 85500: cum = 0.7
  // 85490: cum = 0.7 + 2.4 = 3.1
  // 85480: cum = 3.1 + 0.9 = 4.0
  assert.equal(snap.bids[0].cumulative, 0.7);
  assert.equal(snap.bids[1].cumulative, 3.1);
  assert.equal(snap.bids[2].cumulative, 4.0);

  // 4. Spread: 85510 - 85500 = 10
  assert.equal(snap.spread, 10);

  // 5. Depth Imbalance:
  // Total bid volume = 4.0
  // Total ask volume = 2.45
  // Total = 6.45
  // Bid Ratio = (4.0 / 6.45) * 100 = 62.0%
  // Ask Ratio = 38.0%
  assert.equal(snap.imbalance.bidRatio, 62.0);
  assert.equal(snap.imbalance.askRatio, 38.0);

  store.destroy();
});

test('OrderBookStore: 50ms batching delivers bounded presentation updates', async () => {
  const store = new OrderBookStore('binance', 'BTC/USDT', 5);

  let deliveryCount = 0;
  const unsub = store.subscribe(() => {
    deliveryCount++;
  });

  // Rapidly push 50 book updates
  for (let i = 0; i < 50; i++) {
    store.pushBook({
      venue: 'binance',
      symbol: 'BTC/USDT',
      bids: [[50000 + i, 1]],
      asks: [[50001 + i, 1]],
      timestamp: Date.now(),
    });
  }

  // Immediately after pushing, store hasn't flooded subscriber 50 times
  assert.ok(deliveryCount <= 2, `Subscriber not spammed synchronously (got ${deliveryCount})`);

  // Wait 120ms to allow batch ticks (approx 2 ticks)
  await new Promise((r) => setTimeout(r, 120));

  assert.ok(deliveryCount >= 2 && deliveryCount <= 4, `Batch updates bounded (got ${deliveryCount})`);

  unsub();
  store.destroy();
});

test('OrderBookStore: aggregates price levels by tickSize grouping', () => {
  const store = new OrderBookStore('okx', 'BTC/USDT', 5, 10);

  const rawBook: OrderBook = {
    venue: 'okx',
    symbol: 'BTC/USDT',
    bids: [
      [84294.5, 1.0],
      [84291.0, 1.5],
      [84285.0, 2.0],
    ],
    asks: [
      [84296.0, 0.5],
      [84299.5, 0.8],
      [84305.0, 1.2],
    ],
    timestamp: Date.now(),
  };

  store.pushBook(rawBook);
  const snap = store.getSnapshot();
  assert.ok(snap);

  // Exactly 5 bids and 5 asks (10 lines total) guaranteed:
  assert.equal(snap.bids.length, 5, 'Exactly 5 bid lines');
  assert.equal(snap.asks.length, 5, 'Exactly 5 ask lines');

  // Bids grouped by 10:
  // 84294.5 & 84291.0 -> floor to 84290: size = 1.0 + 1.5 = 2.5
  // 84285.0 -> floor to 84280: size = 2.0
  assert.equal(snap.bids[0].price, 84290);
  assert.equal(snap.bids[0].size, 2.5);
  assert.equal(snap.bids[1].price, 84280);
  assert.equal(snap.bids[1].size, 2.0);

  // Asks grouped by 10:
  // 84296.0 & 84299.5 -> ceil to 84300: size = 0.5 + 0.8 = 1.3
  // 84305.0 -> ceil to 84310: size = 1.2
  // Visual order: highest ask at top (84340), lowest ask touching spread (84300)
  assert.equal(snap.asks[4].price, 84300, 'Lowest ask touches spread');
  assert.equal(snap.asks[4].size, 1.3);
  assert.equal(snap.asks[3].price, 84310);
  assert.equal(snap.asks[3].size, 1.2);
  assert.equal(snap.asks[0].price, 84340, 'Highest ask at top');

  // Dynamic setGrouping change back to Auto (null)
  store.setGrouping(null);
  const autoSnap = store.getSnapshot();
  assert.ok(autoSnap);
  assert.equal(autoSnap.bids.length, 5, 'Auto also preserves 5 bids');
  assert.equal(autoSnap.asks.length, 5, 'Auto also preserves 5 asks');
  assert.equal(autoSnap.bids[0].price, 84294.5);
  assert.equal(autoSnap.bids[0].size, 1.0);

  store.destroy();
});
