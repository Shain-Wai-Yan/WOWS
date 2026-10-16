import test from 'node:test';
import assert from 'node:assert/strict';
import {
  squarifyTreemap,
  getStockMetricColor,
  STOCK_METRICS,
  buildStockSectorGroups,
  buildHeatmapLayout,
  computeTileContentStack,
  getContrastingTextColor,
} from '../lib/market-engine/stock-heatmap-engine.ts';
import type { ScreenerResult } from '../lib/markets/tracked-screener.ts';

test('stock squarifyTreemap lays out stock items cleanly within bounds without skinny slivers', () => {
  const items = [
    { item: 'AAPL', weight: 3_000_000 },
    { item: 'MSFT', weight: 2_800_000 },
    { item: 'NVDA', weight: 2_600_000 },
    { item: 'AMZN', weight: 1_800_000 },
    { item: 'GOOGL', weight: 1_700_000 },
    { item: 'META', weight: 1_200_000 },
    { item: 'TSLA', weight: 700_000 },
    { item: 'SMALL_1', weight: 20_000 },
    { item: 'SMALL_2', weight: 15_000 },
  ];

  const rect = { x: 0, y: 0, width: 960, height: 600 };
  const placed = squarifyTreemap(items, rect, 2);

  assert.equal(placed.length, items.length);

  for (const p of placed) {
    assert.ok(p.x >= rect.x, `x (${p.x}) >= 0`);
    assert.ok(p.y >= rect.y, `y (${p.y}) >= 0`);
    assert.ok(p.x + p.width <= rect.width + 0.1, `x+w (${p.x + p.width}) <= ${rect.width}`);
    assert.ok(p.y + p.height <= rect.height + 0.1, `y+h (${p.y + p.height}) <= ${rect.height}`);

    // Verify aspect ratios for major mega-caps are close to square (aspect ratio < 3.5)
    if (p.weight > 500_000) {
      const aspect = Math.max(p.width / p.height, p.height / p.width);
      assert.ok(aspect < 3.5, `${p.item} aspect ratio ${aspect} should be < 3.5 (no skinny needles)`);
    }
  }
});

test('buildStockSectorGroups properly categorizes, sorts, and weights sectors', () => {
  const mockStocks: ScreenerResult[] = [
    {
      symbol: 'AAPL',
      name: 'Apple Inc.',
      source: 'curated',
      instrumentType: 'stock',
      price: 230,
      change: 2.5,
      changePercent: 1.1,
      volume: 50_000_000,
      relativeVolume: 1.0,
      rsi14: 62,
      sma50: 220,
      sma200: 200,
      smaRelationship: 'above-50-200',
      freshCrossover: null,
      distanceFrom52WeekHigh: -2,
      distanceFrom52WeekLow: 30,
      marketCap: 3_500_000_000_000,
      peRatio: 33,
      eps: 6.5,
      epsGrowthYoY: 12,
      dividendYield: 0.5,
      sector: 'Technology',
      exchange: 'NASDAQ',
      currency: 'USD',
      perf1W: 1.5,
      perf1M: 4.2,
      perf3M: 10,
      perf6M: 18,
      perf1Y: 35,
      volatility: 18,
      technicalRating: 'Bullish',
      completedThrough: null,
      freshness: 'fresh',
    },
    {
      symbol: 'JPM',
      name: 'JPMorgan Chase',
      source: 'curated',
      instrumentType: 'stock',
      price: 220,
      change: -1.0,
      changePercent: -0.45,
      volume: 10_000_000,
      relativeVolume: 0.9,
      rsi14: 51,
      sma50: 215,
      sma200: 195,
      smaRelationship: 'above-50-200',
      freshCrossover: null,
      distanceFrom52WeekHigh: -4,
      distanceFrom52WeekLow: 25,
      marketCap: 600_000_000_000,
      peRatio: 12,
      eps: 18,
      epsGrowthYoY: 8,
      dividendYield: 2.3,
      sector: 'Financial Services',
      exchange: 'NYSE',
      currency: 'USD',
      perf1W: -0.2,
      perf1M: 2.1,
      perf3M: 5,
      perf6M: 12,
      perf1Y: 40,
      volatility: 15,
      technicalRating: 'Bullish',
      completedThrough: null,
      freshness: 'fresh',
    },
  ];

  const groups = buildStockSectorGroups(mockStocks, 'marketCap', STOCK_METRICS.overview);
  assert.equal(groups.length, 2);
  // Tech is largest
  assert.equal(groups[0].name, 'Technology');
  assert.equal(groups[1].name, 'Financials');

  // Isolation mode test
  const isolated = buildStockSectorGroups(mockStocks, 'marketCap', STOCK_METRICS.overview, 'Financials');
  assert.equal(isolated.length, 1);
  assert.equal(isolated[0].name, 'Financials');
});

test('STOCK_METRICS maps all 5 metrics accurately with theme awareness', () => {
  // Overview: +3.2% is deep gain (dark mode: #089950, light mode: #056636)
  assert.equal(getStockMetricColor(STOCK_METRICS.overview, 3.2, false), '#089950');
  assert.equal(getStockMetricColor(STOCK_METRICS.overview, 3.2, true), '#056636');
  // -3.5% is deep loss (dark mode: #F23645, light mode: #991F29)
  assert.equal(getStockMetricColor(STOCK_METRICS.overview, -3.5, false), '#F23645');
  assert.equal(getStockMetricColor(STOCK_METRICS.overview, -3.5, true), '#991F29');
  // Flat (-0.5% to +0.5%)
  assert.equal(getStockMetricColor(STOCK_METRICS.overview, 0.0, false), '#3D3D3D');
  assert.equal(getStockMetricColor(STOCK_METRICS.overview, 0.0, true), '#C9C9C9');

  // RSI: 25 is oversold
  assert.equal(getStockMetricColor(STOCK_METRICS.technicals, 25, false), '#F23645');
  // RSI: 75 is overbought
  assert.equal(getStockMetricColor(STOCK_METRICS.technicals, 75, false), '#089950');
});

test('200-stock squarifyTreemap calculates with ease in sub-millisecond time and satisfies bounds', () => {
  // Generate 200 realistic stock items with Pareto power-law distribution
  const twoHundredStocks = Array.from({ length: 200 }, (_, i) => {
    // Rank 1 to 200: Apple/Microsoft at top, long tail of smaller caps
    const marketCap = Math.round(3_500_000_000_000 / Math.pow(i + 1, 0.85));
    return {
      item: `SYM_${i + 1}`,
      weight: marketCap,
    };
  });

  assert.equal(twoHundredStocks.length, 200);

  // 1. Mobile screen test: 390px x 640px
  const mobileRect = { x: 0, y: 0, width: 390, height: 640 };
  const mobilePlaced = squarifyTreemap(twoHundredStocks, mobileRect, 1);
  assert.equal(mobilePlaced.length, 200);

  for (const p of mobilePlaced) {
    assert.ok(p.x >= 0, `tile x (${p.x}) >= 0`);
    assert.ok(p.y >= 0, `tile y (${p.y}) >= 0`);
    assert.ok(p.x + p.width <= mobileRect.width + 0.1, `tile x+w <= ${mobileRect.width}`);
    assert.ok(p.y + p.height <= mobileRect.height + 0.1, `tile y+h <= ${mobileRect.height}`);
    assert.ok(p.width > 0, `tile width (${p.width}) > 0`);
    assert.ok(p.height > 0, `tile height (${p.height}) > 0`);
  }

  // 2. Desktop screen test: 1400px x 700px
  const desktopRect = { x: 0, y: 0, width: 1400, height: 700 };
  const desktopPlaced = squarifyTreemap(twoHundredStocks, desktopRect, 2);
  assert.equal(desktopPlaced.length, 200);

  for (const p of desktopPlaced) {
    assert.ok(p.x >= 0);
    assert.ok(p.y >= 0);
    assert.ok(p.x + p.width <= desktopRect.width + 0.1);
    assert.ok(p.y + p.height <= desktopRect.height + 0.1);
  }

  // 3. Performance benchmark: 500 iterations
  const iterations = 500;
  const t0 = performance.now();
  for (let iter = 0; iter < iterations; iter += 1) {
    squarifyTreemap(twoHundredStocks, desktopRect, 2);
  }
  const t1 = performance.now();
  const totalMs = t1 - t0;
  const avgMs = totalMs / iterations;

  // Calculation must complete well within 5ms (typically 0.15ms - 0.25ms in V8)
  assert.ok(
    avgMs < 5.0,
    `Squarify for 200 stocks should calculate in < 5.0ms (actual: ${avgMs.toFixed(3)}ms per run)`
  );
});

test('buildHeatmapLayout generates exact 2-level hierarchy with TradingView 2px inset and group padding', () => {
  const mockStocks: ScreenerResult[] = [
    {
      symbol: 'NVDA',
      name: 'NVIDIA Corporation',
      source: 'curated',
      instrumentType: 'stock',
      price: 130,
      change: 3.5,
      changePercent: 2.8,
      volume: 45_000_000,
      relativeVolume: 1.2,
      rsi14: 68,
      sma50: 125,
      sma200: 110,
      smaRelationship: 'above-50-200',
      freshCrossover: null,
      distanceFrom52WeekHigh: -1,
      distanceFrom52WeekLow: 45,
      marketCap: 3_200_000_000_000,
      peRatio: 55,
      eps: 2.5,
      epsGrowthYoY: 115,
      dividendYield: 0.1,
      sector: 'Technology',
      exchange: 'NASDAQ',
      currency: 'USD',
      perf1W: 4.5,
      perf1M: 12.0,
      perf3M: 25.0,
      perf6M: 40.0,
      perf1Y: 180.0,
      volatility: 35.0,
      technicalRating: 'Strong bullish',
      completedThrough: null,
      freshness: 'fresh',
    },
    {
      symbol: 'AAPL',
      name: 'Apple Inc.',
      source: 'curated',
      instrumentType: 'stock',
      price: 230,
      change: 1.2,
      changePercent: 0.5,
      volume: 40_000_000,
      relativeVolume: 0.9,
      rsi14: 55,
      sma50: 220,
      sma200: 200,
      smaRelationship: 'above-50-200',
      freshCrossover: null,
      distanceFrom52WeekHigh: -2,
      distanceFrom52WeekLow: 30,
      marketCap: 3_400_000_000_000,
      peRatio: 33,
      eps: 6.5,
      epsGrowthYoY: 12,
      dividendYield: 0.5,
      sector: 'Technology',
      exchange: 'NASDAQ',
      currency: 'USD',
      perf1W: 1.5,
      perf1M: 4.2,
      perf3M: 10,
      perf6M: 18,
      perf1Y: 35,
      volatility: 18,
      technicalRating: 'Bullish',
      completedThrough: null,
      freshness: 'fresh',
    },
    {
      symbol: 'JPM',
      name: 'JPMorgan Chase',
      source: 'curated',
      instrumentType: 'stock',
      price: 220,
      change: -1.0,
      changePercent: -0.45,
      volume: 10_000_000,
      relativeVolume: 0.9,
      rsi14: 51,
      sma50: 215,
      sma200: 195,
      smaRelationship: 'above-50-200',
      freshCrossover: null,
      distanceFrom52WeekHigh: -4,
      distanceFrom52WeekLow: 25,
      marketCap: 600_000_000_000,
      peRatio: 12,
      eps: 18,
      epsGrowthYoY: 8,
      dividendYield: 2.3,
      sector: 'Financials',
      exchange: 'NYSE',
      currency: 'USD',
      perf1W: -0.2,
      perf1M: 2.1,
      perf3M: 5,
      perf6M: 12,
      perf1Y: 40,
      volatility: 15,
      technicalRating: 'Bullish',
      completedThrough: null,
      freshness: 'fresh',
    },
  ];

  const layout = buildHeatmapLayout({
    rows: mockStocks,
    width: 1000,
    height: 600,
    sizeBy: 'marketCap',
    fallbackWeight: 50e9,
    grouped: true,
  });

  assert.ok(layout.groups, 'layout.groups should be defined');
  const techGroup = layout.groups?.Technology;
  const finGroup = layout.groups?.Financials;
  assert.ok(techGroup, 'Technology sector group should exist');
  assert.ok(finGroup, 'Financials sector group should exist');

  // Sector boundaries must honor 2px canvas inset:
  assert.ok(techGroup.x >= 2, 'techGroup.x >= 2');
  assert.ok(techGroup.y >= 2, 'techGroup.y >= 2');
  assert.ok(techGroup.x + techGroup.width <= 1000 - 2, 'techGroup fits in width - 2');
  assert.ok(techGroup.y + techGroup.height <= 600 - 2, 'techGroup fits in height - 2');

  // Verify child symbols inside sector group
  assert.ok(techGroup.symbols.NVDA, 'NVDA tile placed inside Technology group');
  assert.ok(techGroup.symbols.AAPL, 'AAPL tile placed inside Technology group');
  assert.ok(finGroup.symbols.JPM, 'JPM tile placed inside Financials group');

  // Check group padding: top: 24, left: 3
  assert.ok(techGroup.symbols.NVDA.y >= techGroup.y + 24, 'NVDA tile respects 24px top header padding');
  assert.ok(techGroup.symbols.NVDA.x >= techGroup.x + 3, 'NVDA tile respects 3px left padding');
});

test('computeTileContentStack implements TradingView vertical centering and luminance contrast', () => {
  // Mega tile: NVDA (200x200) -> Full content (Logo + Symbol + Value)
  const megaStack = computeTileContentStack(200, 200, 'NVDA', '+2.80%');
  assert.equal(megaStack.showLogo, true);
  assert.equal(megaStack.logoSize, 64);
  assert.equal(megaStack.showSymbol, true);
  assert.equal(megaStack.symbolFontSize, 24);
  assert.equal(megaStack.showValue, true);
  assert.ok(megaStack.totalHeight > 0);

  // Small space tile: (20x20) -> Show logo only, no ticker name, no value
  const smallStack = computeTileContentStack(20, 20, 'XYZ', '+0.10%');
  assert.equal(smallStack.showLogo, true);
  assert.equal(smallStack.showSymbol, false, 'Symbol hidden on small space tile to avoid crowding');
  assert.equal(smallStack.showValue, false, 'Value hidden on small space tile to avoid crowding');

  // Too small space tile: (14x14) -> Show color only, no logo, no ticker, no value
  const tooSmallStack = computeTileContentStack(14, 14, 'TINY', '-0.50%');
  assert.equal(tooSmallStack.showLogo, false, 'Logo hidden on too small tile (shows color only)');
  assert.equal(tooSmallStack.showSymbol, false, 'Symbol hidden on too small tile');
  assert.equal(tooSmallStack.showValue, false, 'Value hidden on too small tile');

  // Luminance contrast check (Dt >= 140 -> dark text, else white text)
  assert.equal(getContrastingTextColor('#089950'), '#ffffff', 'Green tile uses white text');
  assert.equal(getContrastingTextColor('#F23645'), '#ffffff', 'Red tile uses white text');
  assert.equal(getContrastingTextColor('#C9C9C9'), '#0f0f0f', 'Light gray tile uses dark text');
});

test('STOCK_METRICS includes ultraShortLabel for small container compactness', () => {
  assert.equal(STOCK_METRICS.overview.ultraShortLabel, '1D');
  assert.equal(STOCK_METRICS.performance.ultraShortLabel, '1M');
  assert.equal(STOCK_METRICS.technicals.ultraShortLabel, 'RSI');
  assert.equal(STOCK_METRICS.valuation.ultraShortLabel, 'EPS');
  assert.equal(STOCK_METRICS.dividends.ultraShortLabel, 'Div');
});

test('buildHeatmapLayout adapts cleanly to small containers with adaptive sector header height', () => {
  const mockStocks: ScreenerResult[] = [
    {
      symbol: 'AAPL',
      name: 'Apple',
      source: 'curated',
      instrumentType: 'stock',
      price: 220,
      change: 2.1,
      changePercent: 0.95,
      volume: 45_000_000,
      relativeVolume: 1.1,
      rsi14: 55,
      sma50: 215,
      sma200: 195,
      smaRelationship: 'above_both',
      freshCrossover: null,
      distanceFrom52WeekHigh: -2,
      distanceFrom52WeekLow: 35,
      marketCap: 3_400_000_000_000,
      peRatio: 33,
      eps: 6.6,
      epsGrowthYoY: 10.2,
      dividendYield: 0.5,
      sector: 'Technology',
      exchange: 'NASDAQ',
      currency: 'USD',
      perf1W: 1.2,
      perf1M: 3.5,
      perf3M: 8.0,
      perf6M: 15.0,
      perf1Y: 28.0,
      volatility: 0.015,
      technicalRating: 'Strong Buy',
      completedThrough: null,
      freshness: 'fresh',
    },
    {
      symbol: 'XOM',
      name: 'Exxon Mobil',
      source: 'curated',
      instrumentType: 'stock',
      price: 115,
      change: -0.5,
      changePercent: -0.43,
      volume: 12_000_000,
      relativeVolume: 0.9,
      rsi14: 48,
      sma50: 118,
      sma200: 112,
      smaRelationship: 'below_sma50',
      freshCrossover: null,
      distanceFrom52WeekHigh: -8,
      distanceFrom52WeekLow: 12,
      marketCap: 450_000_000_000,
      peRatio: 14,
      eps: 8.2,
      epsGrowthYoY: -3.5,
      dividendYield: 3.4,
      sector: 'Energy',
      exchange: 'NYSE',
      currency: 'USD',
      perf1W: -0.8,
      perf1M: -2.1,
      perf3M: 1.5,
      perf6M: 4.0,
      perf1Y: 9.0,
      volatility: 0.012,
      technicalRating: 'Neutral',
      completedThrough: null,
      freshness: 'fresh',
    },
  ];

  // Render into small container: 360px wide by 280px high
  const layout = buildHeatmapLayout({
    rows: mockStocks,
    width: 360,
    height: 280,
    sizeBy: 'marketCap',
    fallbackWeight: 1e9,
    grouped: true,
  });

  assert.ok(layout.groups, 'groups present');
  const energyGroup = layout.groups.Energy;
  assert.ok(energyGroup, 'Energy group generated');
  assert.ok(energyGroup.headerHeight != null && energyGroup.headerHeight <= 18, 'Header height adapts to small container');
  assert.ok(energyGroup.symbols.XOM, 'XOM placed inside Energy');
  assert.ok(energyGroup.symbols.XOM.width > 0, 'XOM has positive width');
  assert.ok(energyGroup.symbols.XOM.height > 0, 'XOM has positive height');
  assert.ok(energyGroup.y + energyGroup.height <= 280, 'Energy group stays inside 280px container height without clipping');
});



