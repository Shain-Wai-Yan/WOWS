import type { OHLCV } from '../analytics/types.ts';

export type SmaRelationship = 'above-50-200' | 'above-50' | 'below-50-200' | 'mixed' | 'unavailable';
export type Crossover = 'golden-cross' | 'death-cross' | null;

export interface ScreenerResult {
  symbol: string;
  name: string;
  source: 'watchlist' | 'holding' | 'curated';
  price: number | null;
  change: number | null;
  changePercent: number | null;
  volume: number | null;
  relativeVolume: number | null;
  rsi14: number | null;
  sma50: number | null;
  sma200: number | null;
  smaRelationship: SmaRelationship;
  freshCrossover: Crossover;
  distanceFrom52WeekHigh: number | null;
  distanceFrom52WeekLow: number | null;
  marketCap: number | null;
  peRatio: number | null;
  eps: number | null;
  epsGrowthYoY: number | null;
  dividendYield: number | null;
  sector: string | null;
  exchange: string | null;
  currency: string | null;
  perf1W: number | null;
  perf1M: number | null;
  perf3M: number | null;
  perf6M: number | null;
  perf1Y: number | null;
  volatility: number | null;
  technicalRating: 'Strong bullish' | 'Bullish' | 'Neutral' | 'Bearish' | 'Strong bearish' | 'Unavailable';
  completedThrough: string | null;
  freshness: 'fresh' | 'stale' | 'missing';
}

const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
const sma = (values: number[], length: number) => values.length >= length ? average(values.slice(-length)) : null;

function rsi14(values: number[]): number | null {
  if (values.length < 15) return null;
  let gains = 0;
  let losses = 0;
  for (let i = values.length - 14; i < values.length; i += 1) {
    const change = values[i] - values[i - 1];
    if (change >= 0) gains += change;
    else losses -= change;
  }
  if (losses === 0) return gains === 0 ? 50 : 100;
  return 100 - 100 / (1 + gains / losses);
}

/** Technical screener values from completed daily bars only. */
export function calculateScreenerTechnicals(bars: OHLCV[], nowMs = Date.now()) {
  const todayUtc = new Date(nowMs).toISOString().slice(0, 10);
  const completed = bars
    .filter(bar => new Date(bar.time * 1000).toISOString().slice(0, 10) < todayUtc)
    .sort((a, b) => a.time - b.time);
  const closes = completed.map(bar => bar.close).filter(Number.isFinite);
  const price = closes.at(-1) ?? null;
  const prevClose = closes.length >= 2 ? closes.at(-2) ?? null : null;
  const change = price != null && prevClose != null ? price - prevClose : null;
  const changePercent = price != null && prevClose ? ((price - prevClose) / prevClose) * 100 : null;

  const lastBar = completed.at(-1);
  const volume = lastBar?.volume ?? null;
  const volumes = completed.map(b => b.volume).filter(v => typeof v === 'number' && v > 0);
  const avgVol = volumes.length >= 20 ? average(volumes.slice(-20)) : volumes.length ? average(volumes) : null;
  const relativeVolume = volume != null && avgVol && avgVol > 0 ? Number((volume / avgVol).toFixed(2)) : null;

  const current50 = sma(closes, 50);
  const current200 = sma(closes, 200);
  const prior50 = sma(closes.slice(0, -1), 50);
  const prior200 = sma(closes.slice(0, -1), 200);
  let freshCrossover: Crossover = null;
  if (current50 != null && current200 != null && prior50 != null && prior200 != null) {
    if (prior50 <= prior200 && current50 > current200) freshCrossover = 'golden-cross';
    if (prior50 >= prior200 && current50 < current200) freshCrossover = 'death-cross';
  }
  const relationship: SmaRelationship = price == null || current50 == null || current200 == null
    ? 'unavailable'
    : price > current50 && current50 > current200 ? 'above-50-200'
    : price > current50 ? 'above-50'
    : price < current50 && current50 < current200 ? 'below-50-200'
    : 'mixed';

  const rsi = rsi14(closes);

  // Technical Rating based on RSI + SMA + Crossover
  let technicalRating: ScreenerResult['technicalRating'] = price == null ? 'Unavailable' : 'Neutral';
  let score = 0;
  if (rsi != null) {
    if (rsi > 70) score += 1;
    else if (rsi > 50) score += 1;
    else if (rsi < 30) score -= 2;
    else if (rsi < 45) score -= 1;
  }
  if (relationship === 'above-50-200') score += 2;
  else if (relationship === 'above-50') score += 1;
  else if (relationship === 'below-50-200') score -= 2;
  if (freshCrossover === 'golden-cross') score += 2;
  if (freshCrossover === 'death-cross') score -= 2;

  if (technicalRating !== 'Unavailable') {
    if (score >= 3) technicalRating = 'Strong bullish';
    else if (score >= 1) technicalRating = 'Bullish';
    else if (score <= -3) technicalRating = 'Strong bearish';
    else if (score <= -1) technicalRating = 'Bearish';
  }

  // Performance calculations across periods
  const perf1W = price != null && closes.length >= 6 && closes[closes.length - 6] ? Number((((price - closes[closes.length - 6]) / closes[closes.length - 6]) * 100).toFixed(2)) : null;
  const perf1M = price != null && closes.length >= 22 && closes[closes.length - 22] ? Number((((price - closes[closes.length - 22]) / closes[closes.length - 22]) * 100).toFixed(2)) : null;
  const perf3M = price != null && closes.length >= 64 && closes[closes.length - 64] ? Number((((price - closes[closes.length - 64]) / closes[closes.length - 64]) * 100).toFixed(2)) : null;
  const perf6M = price != null && closes.length >= 127 && closes[closes.length - 127] ? Number((((price - closes[closes.length - 127]) / closes[closes.length - 127]) * 100).toFixed(2)) : null;
  const perf1Y = price != null && closes.length >= 253 && closes[closes.length - 253] ? Number((((price - closes[closes.length - 253]) / closes[closes.length - 253]) * 100).toFixed(2)) : null;

  // 30-day annualized volatility %
  const last30 = closes.slice(-30);
  let volatility: number | null = null;
  if (last30.length >= 10) {
    const returns: number[] = [];
    for (let i = 1; i < last30.length; i++) {
      returns.push((last30[i] - last30[i - 1]) / last30[i - 1]);
    }
    const mean = average(returns);
    const variance = returns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / returns.length;
    volatility = Number((Math.sqrt(variance) * Math.sqrt(252) * 100).toFixed(2));
  }

  const year = completed.slice(-252);
  const high = year.length ? Math.max(...year.map(bar => bar.high)) : null;
  const low = year.length ? Math.min(...year.map(bar => bar.low)) : null;
  const lastTime = completed.at(-1)?.time ?? null;
  const ageDays = lastTime == null ? Infinity : (nowMs - lastTime * 1000) / 86_400_000;
  return {
    price,
    change,
    changePercent,
    volume,
    averageVolume20: avgVol,
    relativeVolume,
    rsi14: rsi,
    sma50: current50,
    sma200: current200,
    smaRelationship: relationship,
    freshCrossover,
    technicalRating,
    distanceFrom52WeekHigh: price != null && high ? (price / high - 1) * 100 : null,
    distanceFrom52WeekLow: price != null && low ? (price / low - 1) * 100 : null,
    perf1W,
    perf1M,
    perf3M,
    perf6M,
    perf1Y,
    volatility,
    completedThrough: lastTime == null ? null : new Date(lastTime * 1000).toISOString(),
    freshness: (lastTime == null ? 'missing' : ageDays <= 4 ? 'fresh' : 'stale') as 'fresh' | 'stale' | 'missing',
  };
}
