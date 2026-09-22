import type { OHLCV } from './types.ts';

export interface BenchmarkPoint {
  time: number;
  value: number;
}

export interface BenchmarkSeries {
  benchmark: string;
  portfolio: BenchmarkPoint[];
  portfolioEquity: BenchmarkPoint[];
  benchmarkPoints: BenchmarkPoint[];
  portfolioReturn: number;
  benchmarkReturn: number;
  excessReturn: number;
}

const utcDay = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);

export function buildBenchmarkSeries(
  equityPoints: Array<{ t: number; equity: number }>,
  bars: OHLCV[],
  benchmark: string,
): BenchmarkSeries | null {
  const equityByDay = new Map<string, { time: number; value: number }>();
  for (const point of equityPoints) {
    const time = Math.floor(point.t / 1000);
    if (!Number.isFinite(time) || !Number.isFinite(point.equity) || point.equity <= 0) continue;
    const day = utcDay(time);
    const current = equityByDay.get(day);
    if (!current || time > current.time) equityByDay.set(day, { time, value: point.equity });
  }
  const barByDay = new Map<string, OHLCV>();
  for (const bar of bars) {
    if (!Number.isFinite(bar.time) || !Number.isFinite(bar.close) || bar.close <= 0) continue;
    barByDay.set(utcDay(bar.time), bar);
  }
  const shared = [...equityByDay.keys()].filter((day) => barByDay.has(day)).sort();
  if (shared.length < 2) return null;
  const baseEquity = equityByDay.get(shared[0])!.value;
  const baseBenchmark = barByDay.get(shared[0])!.close;
  const portfolio = shared.map((day) => ({ time: barByDay.get(day)!.time, value: (equityByDay.get(day)!.value / baseEquity - 1) * 100 }));
  const portfolioEquity = shared.map((day) => ({ time: barByDay.get(day)!.time, value: equityByDay.get(day)!.value }));
  const benchmarkPoints = shared.map((day) => ({ time: barByDay.get(day)!.time, value: (barByDay.get(day)!.close / baseBenchmark - 1) * 100 }));
  const portfolioReturn = portfolio.at(-1)!.value;
  const benchmarkReturn = benchmarkPoints.at(-1)!.value;
  return { benchmark, portfolio, portfolioEquity, benchmarkPoints, portfolioReturn, benchmarkReturn, excessReturn: portfolioReturn - benchmarkReturn };
}
