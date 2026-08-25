/**
 * Market movers, from Yahoo's predefined screeners.
 *
 * Server-side only, like every other provider call in this app — the browser
 * talks to `/api/markets/movers` and never to Yahoo directly.
 *
 * Note the endpoint choice: Yahoo's batch quote API (`/v7/finance/quote`) now
 * requires a crumb and returns 401 without one, but the predefined screeners
 * still answer anonymously and carry the same price fields, so movers come
 * from there rather than from a list of symbols plus a batch quote.
 */
import { TtlCache } from '../../lib/route-cache.ts';

export const MOVER_CATEGORIES = ['gainers', 'losers', 'actives', 'crypto'] as const;
export type MoverCategory = (typeof MOVER_CATEGORIES)[number];

const SCREENER_IDS: Record<MoverCategory, string> = {
  gainers: 'day_gainers',
  losers: 'day_losers',
  actives: 'most_actives',
  crypto: 'all_cryptocurrencies_us',
};

export interface Mover {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number | null;
  marketCap: number | null;
  exchange: string | null;
}

/**
 * Every visitor gets the same movers, so this is cached per category rather
 * than per request. Two minutes is short enough to feel live on a page that
 * also polls, and long enough that a burst of traffic doesn't turn into a
 * burst of upstream calls on a free tier.
 */
const CACHE_TTL_MS = 2 * 60 * 1000;
const cache = new TtlCache<Mover[]>(MOVER_CATEGORIES.length * 2, CACHE_TTL_MS);

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped JSON from Yahoo's screener */
function toMover(quote: any): Mover | null {
  const symbol = quote?.symbol;
  const price = Number(quote?.regularMarketPrice);

  if (!symbol || !Number.isFinite(price)) return null;

  return {
    symbol: String(symbol),
    name: String(quote.shortName || quote.longName || symbol),
    price,
    change: Number(quote.regularMarketChange) || 0,
    changePercent: Number(quote.regularMarketChangePercent) || 0,
    volume: Number.isFinite(Number(quote.regularMarketVolume)) ? Number(quote.regularMarketVolume) : null,
    marketCap: Number.isFinite(Number(quote.marketCap)) ? Number(quote.marketCap) : null,
    exchange: quote.fullExchangeName ? String(quote.fullExchangeName) : null,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function getMovers(category: MoverCategory, count = 25): Promise<Mover[]> {
  const key = `${category}:${count}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const url =
    `https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved` +
    `?scrIds=${SCREENER_IDS[category]}&count=${count}`;

  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    cache: 'no-store',
  });

  if (!res.ok) throw new Error(`Yahoo screener ${category} failed: ${res.status}`);

  const data = await res.json();
  const quotes = data?.finance?.result?.[0]?.quotes;

  const movers = Array.isArray(quotes)
    ? quotes.map(toMover).filter((m): m is Mover => m !== null)
    : [];

  // Don't cache an empty result — that is far more likely to be a bad response
  // than a genuinely empty market, and caching it would pin the page blank for
  // the full TTL.
  if (movers.length > 0) cache.set(key, movers);

  return movers;
}

export function isMoverCategory(value: string | null): value is MoverCategory {
  return !!value && (MOVER_CATEGORIES as readonly string[]).includes(value);
}
