import type { OHLCV } from '../analytics/types.ts';
import type { InstrumentType } from './instrument-classification.ts';

export type SmaRelationship = 'above-50-200' | 'above-50' | 'below-50-200' | 'mixed' | 'unavailable';
export type Crossover = 'golden-cross' | 'death-cross' | null;

export interface ScreenerResult {
  symbol: string;
  name: string;
  source: 'watchlist' | 'holding' | 'curated';
  instrumentType: InstrumentType;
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
  let averageGain = 0;
  let averageLoss = 0;
  for (let i = 1; i <= 14; i += 1) {
    const change = values[i] - values[i - 1];
    if (change >= 0) averageGain += change;
    else averageLoss -= change;
  }
  averageGain /= 14;
  averageLoss /= 14;

  for (let i = 15; i < values.length; i += 1) {
    const change = values[i] - values[i - 1];
    const gain = Math.max(change, 0);
    const loss = Math.max(-change, 0);
    averageGain = (averageGain * 13 + gain) / 14;
    averageLoss = (averageLoss * 13 + loss) / 14;
  }

  if (averageLoss === 0) return averageGain === 0 ? 50 : 100;
  return 100 - 100 / (1 + averageGain / averageLoss);
}

import {
  classifyInstrument,
  isCryptoTicker,
} from './instrument-classification.ts';

export { classifyInstrument, isCryptoTicker, type InstrumentType };

export interface ScreenerTechnicalsOptions {
  nowMs?: number;
  assetType?: InstrumentType;
  symbol?: string;
}

function calculateLookbackPerf(
  completed: OHLCV[],
  closes: number[],
  lookbackDays: number,
  tradingIntervals: number,
  isCrypto: boolean,
): number | null {
  const price = closes.at(-1);
  if (price == null) return null;

  if (!isCrypto) {
    const requiredLength = tradingIntervals + 1;
    if (closes.length < requiredLength) return null;
    const basePrice = closes[closes.length - requiredLength];
    return basePrice > 0 ? Number((((price - basePrice) / basePrice) * 100).toFixed(2)) : null;
  }

  const lastBar = completed.at(-1);
  if (!lastBar) return null;

  let basePrice: number | null = null;
  const targetTime = lastBar.time - lookbackDays * 86400;

  // For crypto: select the most recent bar at or before the target timestamp ("as of" date),
  // avoiding forward lookahead bias. Allow up to 2 days tolerance for missing historical bars.
  for (let i = completed.length - 1; i >= 0; i--) {
    if (completed[i].time <= targetTime) {
      if (targetTime - completed[i].time <= 2 * 86400) {
        basePrice = completed[i].close;
      }
      break;
    }
  }

  if (basePrice == null) {
    const requiredLength = lookbackDays + 1;
    if (closes.length < requiredLength) return null;
    basePrice = closes[closes.length - requiredLength];
  }

  return basePrice != null && basePrice > 0
    ? Number((((price - basePrice) / basePrice) * 100).toFixed(2))
    : null;
}

function appearsContinuous24x7(bars: OHLCV[]): boolean {
  return bars.some((bar) => {
    const day = new Date(bar.time * 1000).getUTCDay();
    return day === 0 || day === 6;
  });
}

/** Technical screener values from completed daily bars only. */
export function calculateScreenerTechnicals(
  bars: OHLCV[],
  optionsOrNowMs: number | ScreenerTechnicalsOptions = Date.now(),
) {
  const options: ScreenerTechnicalsOptions =
    typeof optionsOrNowMs === 'number'
      ? { nowMs: optionsOrNowMs, assetType: 'stock' }
      : optionsOrNowMs;
  const nowMs = options.nowMs ?? Date.now();

  const todayUtc = new Date(nowMs).toISOString().slice(0, 10);
  const completed = bars
    .filter(bar => new Date(bar.time * 1000).toISOString().slice(0, 10) < todayUtc)
    .sort((a, b) => a.time - b.time);

  const classification = classifyInstrument(options.symbol ?? '', options.assetType);
  const isFuture = Boolean(options.symbol?.endsWith('=F') || classification === 'future');
  const isCrypto =
    classification === 'crypto' ||
    (classification === 'unknown' && !isFuture && appearsContinuous24x7(completed));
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

  // Performance calculations across periods (stocks: 5/21/63/126/252 trading sessions; crypto: 7/30/90/180/365 calendar days)
  const perf1W = calculateLookbackPerf(completed, closes, 7, 5, isCrypto);
  const perf1M = calculateLookbackPerf(completed, closes, 30, 21, isCrypto);
  const perf3M = calculateLookbackPerf(completed, closes, 90, 63, isCrypto);
  const perf6M = calculateLookbackPerf(completed, closes, 180, 126, isCrypto);
  const perf1Y = calculateLookbackPerf(completed, closes, 365, 252, isCrypto);

  // 30-day annualized volatility % (sqrt(365) for crypto 24/7 markets, sqrt(252) for equity sessions)
  const last30 = closes.slice(-30);
  let volatility: number | null = null;
  if (last30.length >= 10) {
    const returns: number[] = [];
    for (let i = 1; i < last30.length; i++) {
      returns.push((last30[i] - last30[i - 1]) / last30[i - 1]);
    }
    const mean = average(returns);
    const variance = returns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / returns.length;
    const annualizationFactor = isCrypto ? Math.sqrt(365) : Math.sqrt(252);
    volatility = Number((Math.sqrt(variance) * annualizationFactor * 100).toFixed(2));
  }

  const lastTime = completed.at(-1)?.time ?? null;
  const yearBars = isCrypto
    ? (lastTime != null
        ? completed.filter(bar => bar.time >= lastTime - 365 * 86400)
        : completed.slice(-365))
    : completed.slice(-252);
  const year = yearBars.length ? yearBars : completed.slice(isCrypto ? -365 : -252);
  const high = year.length ? Math.max(...year.map(bar => bar.high)) : null;
  const low = year.length ? Math.min(...year.map(bar => bar.low)) : null;
  const ageDays = lastTime == null ? Infinity : (nowMs - lastTime * 1000) / 86_400_000;
  const freshThresholdDays = isCrypto ? 2 : 4;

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
    freshness: (lastTime == null ? 'missing' : ageDays <= freshThresholdDays ? 'fresh' : 'stale') as 'fresh' | 'stale' | 'missing',
    instrumentType: (isCrypto ? 'crypto' : isFuture ? 'future' : 'stock') as InstrumentType,
  };
}
