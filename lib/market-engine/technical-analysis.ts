export type TechnicalSignal = 'buy' | 'neutral' | 'sell';

export interface TechnicalIndicator {
  name: string;
  value: number;
  displayValue: string;
  signal: TechnicalSignal;
}

export interface TechnicalSummary {
  signal: TechnicalSignal;
  score: number;
  buy: number;
  neutral: number;
  sell: number;
  indicators: TechnicalIndicator[];
}

function finiteCloses(values: number[]): number[] {
  return values.filter((value) => Number.isFinite(value) && value > 0);
}

function sma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((sum, value) => sum + value, 0) / period;
}

function ema(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const seed = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  const multiplier = 2 / (period + 1);
  return values.slice(period).reduce(
    (previous, value) => (value - previous) * multiplier + previous,
    seed,
  );
}

function rsi(values: number[], period = 14): number | null {
  if (values.length <= period) return null;
  const changes = values.slice(-(period + 1));
  let gains = 0;
  let losses = 0;
  for (let index = 1; index < changes.length; index++) {
    const delta = changes[index] - changes[index - 1];
    if (delta >= 0) gains += delta;
    else losses -= delta;
  }
  if (losses === 0) return gains === 0 ? 50 : 100;
  const relativeStrength = (gains / period) / (losses / period);
  return 100 - (100 / (1 + relativeStrength));
}

function signalForRsi(value: number): TechnicalSignal {
  if (value < 35) return 'buy';
  if (value > 65) return 'sell';
  return 'neutral';
}

function signalForComparison(value: number, reference: number, tolerance = 0.001): TechnicalSignal {
  const delta = (value - reference) / reference;
  if (delta > tolerance) return 'buy';
  if (delta < -tolerance) return 'sell';
  return 'neutral';
}

export function analyzeCloseSeries(rawValues: number[]): TechnicalSummary | null {
  const values = finiteCloses(rawValues);
  if (values.length < 27) return null;

  const last = values.at(-1)!;
  const previous = values.at(-2)!;
  const sma10 = sma(values, 10)!;
  const sma20 = sma(values, 20)!;
  const ema12 = ema(values, 12)!;
  const ema26 = ema(values, 26)!;
  const rsi14 = rsi(values, 14)!;
  const periodOpen = values[0];
  const momentum = ((last - periodOpen) / periodOpen) * 100;
  const oneBarMomentum = ((last - previous) / previous) * 100;

  const indicators: TechnicalIndicator[] = [
    { name: 'RSI (14)', value: rsi14, displayValue: rsi14.toFixed(1), signal: signalForRsi(rsi14) },
    { name: 'SMA (10)', value: sma10, displayValue: sma10.toPrecision(7), signal: signalForComparison(last, sma10) },
    { name: 'SMA (20)', value: sma20, displayValue: sma20.toPrecision(7), signal: signalForComparison(last, sma20) },
    { name: 'EMA (12)', value: ema12, displayValue: ema12.toPrecision(7), signal: signalForComparison(last, ema12) },
    { name: 'EMA trend', value: ema12 - ema26, displayValue: (ema12 - ema26).toPrecision(5), signal: signalForComparison(ema12, ema26, 0.0005) },
    { name: 'Period momentum', value: momentum, displayValue: `${momentum >= 0 ? '+' : ''}${momentum.toFixed(2)}%`, signal: signalForComparison(last, periodOpen, 0.002) },
    { name: 'Latest candle', value: oneBarMomentum, displayValue: `${oneBarMomentum >= 0 ? '+' : ''}${oneBarMomentum.toFixed(2)}%`, signal: signalForComparison(last, previous, 0.0005) },
  ];

  const buy = indicators.filter((indicator) => indicator.signal === 'buy').length;
  const sell = indicators.filter((indicator) => indicator.signal === 'sell').length;
  const neutral = indicators.length - buy - sell;
  const score = (buy - sell) / indicators.length;
  const signal: TechnicalSignal = score >= 0.2 ? 'buy' : score <= -0.2 ? 'sell' : 'neutral';

  return { signal, score, buy, neutral, sell, indicators };
}
