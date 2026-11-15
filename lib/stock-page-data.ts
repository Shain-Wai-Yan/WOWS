import 'server-only';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { getStockQuote, getCompanyProfile, getKeyMetrics, getNews } from './actions/finnhub.actions.ts';
import { tickerFor } from './seo/symbol-format.ts';

// Page-specific data-cache boundaries. Trading/watchlist loaders retain their
// existing freshness. Cache Components is not enabled in this application.
const quote = unstable_cache((symbol: string) => getStockQuote(symbol, undefined, false), ['stock-page-quote-v2'], { revalidate: 300 });
const profile = unstable_cache(getCompanyProfile, ['stock-page-profile-v1'], { revalidate: 86400 });
// EPS/P-E source data already refreshes hourly. Do not imply that a five-minute
// outer cache makes those financial fundamentals fresher than their source.
const metrics = unstable_cache(getKeyMetrics, ['stock-page-metrics-v1'], { revalidate: 3600 });
const news = unstable_cache(async (symbol: string) => getNews([symbol]), ['stock-page-news-v1'], { revalidate: 300 });

function normalize(symbol: string): string | null {
  const normalized = symbol.trim().toUpperCase();
  return /^[A-Z0-9.^=_:/-]{1,64}$/.test(normalized) ? normalized : null;
}

/** Public inputs only: never pass sessions, request headers or user IDs here. */
export const getPublicStockPageData = cache(async (symbol: string) => {
  const normalized = normalize(symbol);
  if (!normalized) return { quote: null, profile: null, metrics: null };
  const isUsListing = tickerFor(normalized) === normalized;
  const [quoteData, profileData, metricData] = await Promise.all([
    quote(normalized).catch(() => null),
    isUsListing ? profile(normalized).catch(() => null) : null,
    isUsListing ? metrics(normalized).catch(() => null) : null,
  ]);
  return { quote: quoteData, profile: profileData, metrics: metricData };
});

export async function getPublicStockPageNews(symbol: string) {
  const normalized = normalize(symbol);
  return normalized ? news(normalized).catch(() => []) : [];
}
