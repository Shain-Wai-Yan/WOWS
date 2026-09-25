import { HOURS_PER_DAY_SQRT, DAYS_PER_WEEK_SQRT } from './constants';

export function formatCurrencyCompact(value: number): string {
  if (value >= 1e12) return `$${(value / 1e12).toFixed(1)}T`;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
  return `$${value.toFixed(2)}`;
}

export function formatCryptoPrice(price: number): string {
  if (price >= 1000) return `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (price >= 1) return `$${price.toFixed(4)}`;
  if (price >= 0.001) return `$${price.toFixed(6)}`;
  return `$${price.toFixed(8)}`;
}

/**
 * Resamples an arbitrary length price array down to targetCount points
 */
export function samplePoints(points: number[] | undefined, targetCount = 24): number[] {
  if (!points || points.length === 0) return [];
  if (points.length <= targetCount) return points;

  const result: number[] = [];
  const step = (points.length - 1) / (targetCount - 1);
  for (let i = 0; i < targetCount; i++) {
    const idx = Math.min(Math.round(i * step), points.length - 1);
    result.push(points[idx]);
  }
  return result;
}

/**
 * 24h volume over capitalisation — turnover ratio.
 * Excludes assets without confirmed market cap.
 */
export function calculateTurnover(volume24h: number, marketCap: number | null): number | null {
  if (marketCap === null || marketCap <= 0 || volume24h <= 0) return null;
  return volume24h / marketCap;
}

/**
 * Median turnover across liquid assets with real market capitalizations.
 */
export function calculateMedianTurnover(turnovers: number[]): number | null {
  if (turnovers.length === 0) return null;
  const sorted = [...turnovers].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const med = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return med > 0 ? med : null;
}

/**
 * Largest daily-equivalent move across available windows.
 * Omits unobserved windows rather than manufacturing fake percentages.
 */
export function calculateVolatilityScore(
  change1h: number | null,
  change24h: number,
  change7d: number | null
): number {
  const scores: number[] = [Math.abs(change24h)];
  if (change1h !== null) {
    scores.push(Math.abs(change1h) * HOURS_PER_DAY_SQRT);
  }
  if (change7d !== null) {
    scores.push(Math.abs(change7d) / DAYS_PER_WEEK_SQRT);
  }
  return Math.max(...scores);
}
