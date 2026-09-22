import type { OHLCV } from './types.ts';

export interface CorrelationCell {
  symbolA: string;
  symbolB: string;
  value: number | null;
  observations: number;
  start: number | null;
  end: number | null;
}

export interface CorrelationResult {
  symbols: string[];
  lookback: number;
  cells: CorrelationCell[];
}

function intervalReturns(bars: OHLCV[]): Map<string, { value: number; end: number }> {
  const sorted = [...bars].filter((bar) => Number.isFinite(bar.time) && Number.isFinite(bar.close) && bar.close > 0).sort((a, b) => a.time - b.time);
  const result = new Map<string, { value: number; end: number }>();
  for (let i = 1; i < sorted.length; i += 1) {
    const previous = sorted[i - 1];
    const current = sorted[i];
    // Daily providers timestamp bars at different UTC hours. The return belongs
    // to the session's calendar date, not to the provider-specific timestamp.
    const sessionDate = new Date(current.time * 1000).toISOString().slice(0, 10);
    result.set(sessionDate, { value: current.close / previous.close - 1, end: current.time });
  }
  return result;
}

export function calculateCorrelationMatrix(history: Record<string, OHLCV[]>, lookback = 90, minimum = 60): CorrelationResult {
  const symbols = Object.keys(history).sort();
  const returns = Object.fromEntries(symbols.map((symbol) => [symbol, intervalReturns(history[symbol] ?? [])]));
  const cells: CorrelationCell[] = [];
  for (const symbolA of symbols) {
    for (const symbolB of symbols) {
      if (symbolA === symbolB) {
        const observations = Math.min(lookback, returns[symbolA].size);
        cells.push({ symbolA, symbolB, value: observations >= minimum ? 1 : null, observations, start: null, end: null });
        continue;
      }
      const paired = [...returns[symbolA].entries()]
        .flatMap(([key, a]) => {
          const b = returns[symbolB].get(key);
          return b ? [{ a: a.value, b: b.value, end: a.end }] : [];
        })
        .sort((a, b) => a.end - b.end)
        .slice(-lookback);
      let value: number | null = null;
      if (paired.length >= minimum) {
        const meanA = paired.reduce((sum, point) => sum + point.a, 0) / paired.length;
        const meanB = paired.reduce((sum, point) => sum + point.b, 0) / paired.length;
        let covariance = 0;
        let varianceA = 0;
        let varianceB = 0;
        for (const point of paired) {
          const a = point.a - meanA;
          const b = point.b - meanB;
          covariance += a * b;
          varianceA += a * a;
          varianceB += b * b;
        }
        if (varianceA > 0 && varianceB > 0) value = covariance / Math.sqrt(varianceA * varianceB);
      }
      cells.push({
        symbolA, symbolB, value, observations: paired.length,
        start: paired[0]?.end ?? null, end: paired[paired.length - 1]?.end ?? null,
      });
    }
  }
  return { symbols, lookback, cells };
}
