import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateScreenerTechnicals, isCryptoTicker, classifyInstrument } from '../lib/markets/tracked-screener.ts';

test('calculates completed-bar screener values', () => {
  const start = Date.UTC(2025, 0, 1) / 1000;
  const bars = Array.from({ length: 253 }, (_, i) => ({ time: start + i * 86400, open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 1000 }));
  const result = calculateScreenerTechnicals(bars, Date.UTC(2026, 0, 1));
  assert.equal(result.rsi14, 100);
  assert.equal(result.smaRelationship, 'above-50-200');
  assert.ok(result.distanceFrom52WeekHigh! < 0);
});

test('uses Wilder smoothing for RSI after the initial 14 periods', () => {
  const closes = [
    44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84,
    46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00, 46.03, 46.41,
    46.22, 45.64,
  ];
  const start = Date.UTC(2025, 0, 1) / 1000;
  const bars = closes.map((close, index) => ({
    time: start + index * 86400,
    open: close,
    high: close,
    low: close,
    close,
    volume: 1000,
  }));
  const result = calculateScreenerTechnicals(bars, Date.UTC(2025, 1, 1));
  assert.ok(result.rsi14 != null);
  assert.ok(Math.abs(result.rsi14 - 57.92) < 0.02, `received ${result.rsi14}`);
});

test('applies asset-aware performance lookbacks for crypto vs stocks', () => {
  // Generate 400 daily bars with a linear price rise of $1/day from 100
  const start = Date.UTC(2025, 0, 1) / 1000;
  const bars = Array.from({ length: 400 }, (_, i) => ({
    time: start + i * 86400,
    open: 100 + i,
    high: 101 + i,
    low: 99 + i,
    close: 100 + i,
    volume: 1000,
  }));
  const nowMs = (start + 400 * 86400) * 1000;

  const stockResult = calculateScreenerTechnicals(bars, { nowMs, assetType: 'stock' });
  const cryptoResult = calculateScreenerTechnicals(bars, { nowMs, assetType: 'crypto' });

  // For a stock:
  // 1W uses 5 trading days lookback (6 closes) -> close is 499, baseline 5 days ago is 494
  // For crypto:
  // 1W uses 7 calendar days lookback (8 closes) -> close is 499, baseline 7 days ago is 492
  assert.ok(stockResult.perf1W != null && cryptoResult.perf1W != null);
  assert.equal(stockResult.perf1W, Number((((499 - 494) / 494) * 100).toFixed(2)));
  assert.equal(cryptoResult.perf1W, Number((((499 - 492) / 492) * 100).toFixed(2)));

  // 1M: stock uses 21 trading sessions; crypto uses 30 calendar days
  assert.ok(stockResult.perf1M != null && cryptoResult.perf1M != null);
  assert.equal(stockResult.perf1M, Number((((499 - (499 - 21)) / (499 - 21)) * 100).toFixed(2)));
  assert.equal(cryptoResult.perf1M, Number((((499 - (499 - 30)) / (499 - 30)) * 100).toFixed(2)));

  // 1Y: stock uses 252 trading sessions; crypto uses 365 calendar days
  assert.ok(stockResult.perf1Y != null && cryptoResult.perf1Y != null);
  assert.equal(stockResult.perf1Y, Number((((499 - (499 - 252)) / (499 - 252)) * 100).toFixed(2)));
  assert.equal(cryptoResult.perf1Y, Number((((499 - (499 - 365)) / (499 - 365)) * 100).toFixed(2)));
});

test('annualizes volatility using sqrt(365) for crypto and sqrt(252) for stocks', () => {
  const start = Date.UTC(2025, 0, 1) / 1000;
  // Alternating returns
  const bars = Array.from({ length: 40 }, (_, i) => ({
    time: start + i * 86400,
    open: 100,
    high: 105,
    low: 95,
    close: i % 2 === 0 ? 100 : 105,
    volume: 1000,
  }));
  const nowMs = (start + 45 * 86400) * 1000;

  const stockResult = calculateScreenerTechnicals(bars, { nowMs, assetType: 'stock' });
  const cryptoResult = calculateScreenerTechnicals(bars, { nowMs, assetType: 'crypto' });

  assert.ok(stockResult.volatility != null && cryptoResult.volatility != null);
  const ratio = cryptoResult.volatility / stockResult.volatility;
  const expectedRatio = Math.sqrt(365) / Math.sqrt(252);
  assert.ok(Math.abs(ratio - expectedRatio) < 0.01, `ratio ${ratio} vs expected ${expectedRatio}`);
});

test('spans 365 days for crypto 52-week range vs 252 bars for stocks', () => {
  const start = Date.UTC(2024, 0, 1) / 1000;
  // 365 bars: day 0 (364 days ago) has an extreme spike to 1000
  const bars = Array.from({ length: 365 }, (_, i) => ({
    time: start + i * 86400,
    open: 100,
    high: i === 0 ? 1000 : 100,
    low: 95,
    close: 100,
    volume: 1000,
  }));
  const nowMs = (start + 366 * 86400) * 1000;

  const stockResult = calculateScreenerTechnicals(bars, { nowMs, assetType: 'stock' });
  const cryptoResult = calculateScreenerTechnicals(bars, { nowMs, assetType: 'crypto' });

  // For stock, lookback is only last 252 bars, so bar 0 (364 bars ago) is NOT in the 52W window (high is 100, distance is 0)
  assert.equal(stockResult.distanceFrom52WeekHigh, 0);
  // For crypto, lookback spans all 365 days, so bar 0 IS in the 52W window (high is 1000, distance is -90%)
  assert.equal(cryptoResult.distanceFrom52WeekHigh, -90);
});

test('applies tighter 2-day freshness threshold for 24/7 crypto markets vs 4 days for stocks', () => {
  const start = Date.UTC(2025, 0, 1) / 1000;
  const bars = [{
    time: start,
    open: 100,
    high: 105,
    low: 95,
    close: 100,
    volume: 1000,
  }];

  // 3 days after bar close (e.g. over a long equity weekend)
  const threeDaysLater = (start + 3 * 86400) * 1000;

  const stockResult = calculateScreenerTechnicals(bars, { nowMs: threeDaysLater, assetType: 'stock' });
  const cryptoResult = calculateScreenerTechnicals(bars, { nowMs: threeDaysLater, assetType: 'crypto' });

  assert.equal(stockResult.freshness, 'fresh');
  assert.equal(cryptoResult.freshness, 'stale');
});

test('auto-detects crypto assetType from symbol', () => {
  const start = Date.UTC(2025, 0, 1) / 1000;
  const bars = [{
    time: start,
    open: 100,
    high: 105,
    low: 95,
    close: 100,
    volume: 1000,
  }];
  const threeDaysLater = (start + 3 * 86400) * 1000;

  const btcResult = calculateScreenerTechnicals(bars, { nowMs: threeDaysLater, symbol: 'BTCUSDT' });
  const aaplResult = calculateScreenerTechnicals(bars, { nowMs: threeDaysLater, symbol: 'AAPL' });

  assert.equal(btcResult.freshness, 'stale');
  assert.equal(aaplResult.freshness, 'fresh');
});

test('isCryptoTicker prevents false positives for equity tickers ending in USD and bare tokens', () => {
  // Equities ending in USD or qualified on equity exchanges must not be classified as crypto
  assert.equal(isCryptoTicker('USD'), false);
  assert.equal(isCryptoTicker('NASDAQ:USD'), false);
  assert.equal(isCryptoTicker('NYSE:USD'), false);
  assert.equal(isCryptoTicker('AUSD'), false);
  assert.equal(isCryptoTicker('PUSD'), false);
  assert.equal(isCryptoTicker('SPY'), false);
  assert.equal(isCryptoTicker('AAPL'), false);
  assert.equal(isCryptoTicker('GC=F'), false);

  // Ambiguous bare tokens must NOT be inferred as crypto without metadata/hint
  assert.equal(isCryptoTicker('SOL'), false);
  assert.equal(isCryptoTicker('LINK'), false);
  assert.equal(isCryptoTicker('MKR'), false);
  assert.equal(isCryptoTicker('NEAR'), false);
  assert.equal(isCryptoTicker('BTCUSD'), false); // Ambiguous compact USD requires hint

  // Unambiguous crypto pair syntax or qualified exchange prefix
  assert.equal(isCryptoTicker('BTCUSDT'), true);
  assert.equal(isCryptoTicker('ETHUSDT'), true);
  assert.equal(isCryptoTicker('BTC-USD'), true);
  assert.equal(isCryptoTicker('ETH-USD'), true);
  assert.equal(isCryptoTicker('SOL/USD'), true);
  assert.equal(isCryptoTicker('BINANCE:BTCUSDT'), true);
  assert.equal(isCryptoTicker('COINBASE:BTC-USD'), true);

  // Explicit hint overrides ambiguity
  assert.equal(isCryptoTicker('SOL', 'crypto'), true);
  assert.equal(isCryptoTicker('BTCUSD', 'crypto'), true);
  assert.equal(isCryptoTicker('BTCUSDT', 'stock'), false);

  // Structural =F future invariant beats stale crypto hint
  assert.equal(classifyInstrument('GC=F', 'crypto'), 'future');
  assert.equal(isCryptoTicker('GC=F', 'crypto'), false);
});

test('handles missing daily bar in crypto lookback using at-or-before observation without lookahead', () => {
  // 11-day timeline from day 0 to day 10
  // Target 7 days lookback from day 10 is day 3
  // Omit day 3: day 2 close = 200, day 4 close = 400, day 10 close = 500
  const start = Date.UTC(2025, 0, 1) / 1000;
  const days = [0, 1, 2, 4, 5, 6, 7, 8, 9, 10]; // Day 3 is missing
  const bars = days.map((day) => ({
    time: start + day * 86400,
    open: day === 10 ? 500 : day * 100,
    high: day === 10 ? 505 : day * 100 + 5,
    low: day === 10 ? 495 : day * 100 - 5,
    close: day === 10 ? 500 : day === 2 ? 200 : day * 100,
    volume: 1000,
  }));
  const nowMs = (start + 11 * 86400) * 1000;

  const result = calculateScreenerTechnicals(bars, { nowMs, assetType: 'crypto' });

  // For 1W (7 days lookback from day 10):
  // Target is day 3. Day 3 is missing.
  // "As of" at-or-before observation chooses day 2 (close 200), NOT day 4 (close 400).
  // Return = ((500 - 200) / 200) * 100 = 150.00%
  // (If it had lookahead to day 4, it would be ((500 - 400) / 400) * 100 = 25.00%)
  assert.equal(result.perf1W, 150);
});

test('futures with Sunday session bars are not classified as crypto', () => {
  // Start on Friday, include Sunday evening bar (UTC day 0)
  const friday = Date.UTC(2025, 0, 3) / 1000; // Friday
  const sunday = Date.UTC(2025, 0, 5) / 1000; // Sunday
  const monday = Date.UTC(2025, 0, 6) / 1000; // Monday
  const bars = [
    { time: friday, open: 100, high: 105, low: 95, close: 100, volume: 1000 },
    { time: sunday, open: 100, high: 105, low: 95, close: 102, volume: 1000 },
    { time: monday, open: 102, high: 106, low: 98, close: 105, volume: 1000 },
  ];
  const nowMs = (monday + 86400) * 1000;

  const result = calculateScreenerTechnicals(bars, { nowMs, symbol: 'CL=F' });
  // Volatility or lookbacks must respect futures/session rules, not crypto 24/7 calendar
  // 3 bars are not enough for 6 session bars, so perf1W is null
  assert.equal(result.perf1W, null);
  // Freshness threshold for futures is 4 days (not 2 days)
  assert.equal(result.freshness, 'fresh');
});

test('crypto without weekend history honors explicit assetType metadata', () => {
  // 2 weekday bars (e.g. Wednesday and Thursday) - newly listed token
  const wednesday = Date.UTC(2025, 0, 1) / 1000;
  const thursday = Date.UTC(2025, 0, 2) / 1000;
  const bars = [
    { time: wednesday, open: 10, high: 12, low: 9, close: 10, volume: 500 },
    { time: thursday, open: 10, high: 15, low: 10, close: 14, volume: 800 },
  ];

  // 3 days after Thursday (Sunday)
  const sunday = (thursday + 3 * 86400) * 1000;

  // With explicit assetType: 'crypto', it is treated as crypto (2-day freshness threshold -> stale)
  const cryptoResult = calculateScreenerTechnicals(bars, { nowMs: sunday, assetType: 'crypto' });
  assert.equal(cryptoResult.freshness, 'stale');

  // Without crypto classification (e.g. stock), 3 days is fresh (<= 4 days)
  const stockResult = calculateScreenerTechnicals(bars, { nowMs: sunday, assetType: 'stock' });
  assert.equal(stockResult.freshness, 'fresh');
});

test('explicit assetType overrides weekend bar heuristics', () => {
  // Generate 40 bars including weekend sessions
  const start = Date.UTC(2025, 0, 1) / 1000;
  const bars = Array.from({ length: 40 }, (_, i) => ({
    time: start + i * 86400,
    open: 100,
    high: 105,
    low: 95,
    close: i % 2 === 0 ? 100 : 105,
    volume: 1000,
  }));
  const nowMs = (start + 45 * 86400) * 1000;

  // Even though bars have weekend timestamps, explicit assetType: 'stock' forces equity annualization
  const stockResult = calculateScreenerTechnicals(bars, { nowMs, assetType: 'stock' });
  const cryptoResult = calculateScreenerTechnicals(bars, { nowMs, assetType: 'crypto' });

  assert.ok(stockResult.volatility != null && cryptoResult.volatility != null);
  const ratio = cryptoResult.volatility / stockResult.volatility;
  const expectedRatio = Math.sqrt(365) / Math.sqrt(252);
  assert.ok(Math.abs(ratio - expectedRatio) < 0.01);
});



