import { OHLCV, TechnicalAnalytics, TrendState, NullableSeries } from './types';

export function calculateSMA(data: OHLCV[], period: number): number | null {
  if (data.length < period) return null;
  let sum = 0;
  for (let i = data.length - period; i < data.length; i++) {
    sum += data[i].close;
  }
  return sum / period;
}

export function calculateEMA(data: OHLCV[], period: number): NullableSeries {
  if (data.length < period) return [];
  const k = 2 / (period + 1);
  const ema: NullableSeries = new Array(data.length).fill(null);
  
  // Start with SMA for the first valid period
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += data[i].close;
  }
  ema[period - 1] = sum / period;

  for (let i = period; i < data.length; i++) {
    const prevEma = ema[i - 1];
    if (prevEma !== null) {
      ema[i] = (data[i].close - prevEma) * k + prevEma;
    }
  }
  return ema;
}

export function calculateMACD(data: OHLCV[]) {
  if (data.length < 26 + 9) return null;
  const ema12 = calculateEMA(data, 12);
  const ema26 = calculateEMA(data, 26);
  
  const macdLine: NullableSeries = new Array(data.length).fill(null);
  for (let i = 25; i < data.length; i++) {
    if (ema12[i] !== null && ema26[i] !== null) {
      macdLine[i] = ema12[i]! - ema26[i]!;
    }
  }

  // Calculate signal line (9-period EMA of MACD)
  const signalLine: NullableSeries = new Array(data.length).fill(null);
  const k = 2 / (9 + 1);
  
  let macdSum = 0;
  let validCount = 0;
  for (let i = 25; i < 25 + 9; i++) {
    if (macdLine[i] !== null) {
      macdSum += macdLine[i]!;
      validCount++;
    }
  }
  if (validCount === 9) {
    signalLine[25 + 8] = macdSum / 9;
  }

  for (let i = 25 + 9; i < data.length; i++) {
    const prevSignal = signalLine[i - 1];
    const currMacd = macdLine[i];
    if (prevSignal !== null && currMacd !== null) {
      signalLine[i] = (currMacd - prevSignal) * k + prevSignal;
    }
  }

  const latestMacd = macdLine[data.length - 1];
  const latestSignal = signalLine[data.length - 1];
  
  if (latestMacd === null || latestSignal === null) return null;
  const latestHist = latestMacd - latestSignal;

  return {
    value: latestMacd,
    signal: latestSignal,
    histogram: latestHist,
  };
}

export function calculateRSI(data: OHLCV[], period: number = 14): number | null {
  if (data.length <= period) return null;

  let avgGain = 0;
  let avgLoss = 0;

  // Initial average gain/loss
  for (let i = 1; i <= period; i++) {
    const change = data[i].close - data[i - 1].close;
    if (change > 0) avgGain += change;
    else avgLoss += Math.abs(change);
  }
  
  avgGain /= period;
  avgLoss /= period;

  // Wilder's smoothing
  for (let i = period + 1; i < data.length; i++) {
    const change = data[i].close - data[i - 1].close;
    let gain = 0;
    let loss = 0;
    if (change > 0) gain = change;
    else loss = Math.abs(change);

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  if (avgLoss === 0 && avgGain === 0) return 50;
  if (avgLoss === 0) return 100;
  if (avgGain === 0) return 0;
  
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

export function generateTechnicals(data: OHLCV[]): TechnicalAnalytics {
  if (!data || data.length === 0) {
    return {
      rsi14: null,
      macd: null,
      sma50: null,
      sma200: null,
      trend: 'Insufficient data',
      trendReason: 'Not enough historical data.'
    };
  }

  const sma50 = calculateSMA(data, 50);
  const sma200 = calculateSMA(data, 200);
  const rsi14 = calculateRSI(data, 14);
  const macd = calculateMACD(data);

  let trend: TrendState = 'Insufficient data';
  let trendReason = 'Insufficient history to determine SMA structure.';

  const latestPrice = data[data.length - 1].close;

  if (sma50 !== null && sma200 !== null) {
    if (latestPrice > sma50 && sma50 > sma200) {
      trend = 'Bullish';
      trendReason = 'Price > SMA50 > SMA200';
    } else if (latestPrice < sma50 && sma50 < sma200) {
      trend = 'Bearish';
      trendReason = 'Price < SMA50 < SMA200';
    } else {
      trend = 'Neutral';
      trendReason = 'Price and moving averages lack clear alignment.';
    }
  } else if (sma50 !== null) {
    trendReason = latestPrice > sma50 ? 'Price > SMA50, but 200-day history is unavailable.' : 'Price < SMA50, but 200-day history is unavailable.';
  }

  return {
    rsi14,
    macd,
    sma50,
    sma200,
    trend,
    trendReason
  };
}
