import { cache } from 'react';

export interface YahooFundamentals {
  marketCap: number | null;
  peRatio: number | null;
  eps: number | null;
  dividendPerShare: number | null;
  currency: string | null;
  epsGrowthYoY: number | null;
}

interface ReportedPoint {
  currencyCode?: unknown;
  reportedValue?: { raw?: unknown };
}

function latestMetric(result: unknown[], type: string): { value: number | null; currency: string | null } {
  const series = result.find((item) => {
    if (!item || typeof item !== 'object') return false;
    const types = (item as { meta?: { type?: unknown } }).meta?.type;
    return Array.isArray(types) && types.includes(type);
  }) as Record<string, unknown> | undefined;
  const points = series?.[type];
  if (!Array.isArray(points) || points.length === 0) return { value: null, currency: null };
  const point = points.at(-1) as ReportedPoint;
  const raw = point?.reportedValue?.raw;
  return {
    value: typeof raw === 'number' && Number.isFinite(raw) ? raw : null,
    currency: typeof point?.currencyCode === 'string' ? point.currencyCode : null,
  };
}

function computeYoYEpsGrowth(result: unknown[]): number | null {
  const series = result.find((item) => {
    if (!item || typeof item !== 'object') return false;
    const types = (item as { meta?: { type?: unknown } }).meta?.type;
    return Array.isArray(types) && types.includes('trailingDilutedEPS');
  }) as Record<string, unknown> | undefined;
  const points = series?.trailingDilutedEPS;
  if (!Array.isArray(points) || points.length < 5) return null;

  const validPoints = points
    .map((p) => (p as ReportedPoint)?.reportedValue?.raw)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (validPoints.length < 5) return null;

  const latest = validPoints[validPoints.length - 1];
  const prior = validPoints[validPoints.length - 5];
  if (prior == null || prior === 0) return null;

  const growth = ((latest - prior) / Math.abs(prior)) * 100;
  return Number.isFinite(growth) ? Math.round(growth * 100) / 100 : null;
}

export function parseYahooFundamentals(payload: unknown): YahooFundamentals | null {
  if (!payload || typeof payload !== 'object') return null;
  const result = (payload as { timeseries?: { result?: unknown } }).timeseries?.result;
  if (!Array.isArray(result)) return null;
  const marketCap = latestMetric(result, 'trailingMarketCap');
  const pe = latestMetric(result, 'trailingPeRatio');
  const eps = latestMetric(result, 'trailingDilutedEPS');
  const dividend = latestMetric(result, 'trailingDividendPerShare');
  const parsed = {
    marketCap: marketCap.value,
    peRatio: pe.value,
    eps: eps.value,
    dividendPerShare: dividend.value,
    currency: marketCap.currency ?? eps.currency ?? dividend.currency,
    epsGrowthYoY: computeYoYEpsGrowth(result),
  };
  return Object.values(parsed).some((value) => value != null) ? parsed : null;
}

export const getYahooFundamentals = cache(async (rawSymbol: string): Promise<YahooFundamentals | null> => {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!/^[A-Z0-9.^=-]{1,24}$/.test(symbol)) return null;
  const now = Math.floor(Date.now() / 1000);
  const params = new URLSearchParams({
    symbol,
    type: 'trailingMarketCap,trailingPeRatio,trailingDilutedEPS,trailingDividendPerShare',
    period1: String(now - 3 * 365 * 86400),
    period2: String(now),
  });
  try {
    const response = await fetch(
      `https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(symbol)}?${params}`,
      {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        next: { revalidate: 6 * 3600 },
        signal: AbortSignal.timeout(7_000),
      },
    );
    if (!response.ok) return null;
    return parseYahooFundamentals(await response.json());
  } catch {
    return null;
  }
});

