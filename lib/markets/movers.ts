import { unstable_cache } from 'next/cache';
import { getRedis } from '../redis/client.ts';
import { MOVERS_REFRESH_SECONDS, type Mover, type MoverCategory, type MoversSnapshot } from './screener.ts';

const SCREENER_IDS: Record<MoverCategory, string> = {
  gainers: 'day_gainers',
  losers: 'day_losers',
  actives: 'most_actives',
  crypto: 'all_cryptocurrencies_us',
};
const pendingMovers = new Map<MoverCategory, Promise<MoversSnapshot>>();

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

async function fetchMovers(category: MoverCategory): Promise<MoversSnapshot> {
  const url = 'https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved'
    + `?scrIds=${SCREENER_IDS[category]}&count=50`;
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Yahoo screener ${category} failed: ${response.status}`);

  const data = await response.json();
  const quotes = data?.finance?.result?.[0]?.quotes;
  const movers = Array.isArray(quotes)
    ? quotes.map(toMover).filter((mover): mover is Mover => mover !== null)
    : [];
  if (movers.length === 0) throw new Error(`Yahoo screener ${category} returned no usable quotes`);
  return { movers, fetchedAt: new Date().toISOString() };
}

function snapshotKey(category: MoverCategory): string {
  return `wows:market-movers:v1:${category}`;
}

async function refreshMovers(
  category: MoverCategory,
  previous: MoversSnapshot | null | undefined,
  redis: ReturnType<typeof getRedis>,
): Promise<MoversSnapshot> {
  if (previous && Date.now() - Date.parse(previous.fetchedAt) < MOVERS_REFRESH_SECONDS * 1_000) return previous;

  try {
    let refresh = pendingMovers.get(category);
    if (!refresh) {
      refresh = fetchMovers(category).then(async (snapshot) => {
        await redis?.set(snapshotKey(category), snapshot).catch(() => null);
        return snapshot;
      }).finally(() => pendingMovers.delete(category));
      pendingMovers.set(category, refresh);
    }
    return await refresh;
  } catch (error) {
    if (previous) return previous;
    // Next retains its previous entry when revalidation fails without Redis.
    throw error;
  }
}

async function loadCachedMovers(category: MoverCategory): Promise<MoversSnapshot> {
  const redis = getRedis();
  const previous = await redis?.get<MoversSnapshot>(snapshotKey(category)).catch(() => undefined);
  return refreshMovers(category, previous, redis);
}

// Keep ISR and other server-rendered surfaces on Next's data cache. Redis
// shares the snapshot across bundles and preserves it during provider outages.
const getCachedMovers = unstable_cache(
  loadCachedMovers,
  ['market-movers-v1'],
  { revalidate: MOVERS_REFRESH_SECONDS },
);

const getCachedPageMovers = unstable_cache(
  loadCachedMovers,
  ['market-movers-page-v1'],
  { revalidate: 600 },
);

export async function getMoversSnapshot(
  category: MoverCategory,
  count = 25,
  {
    preferShared = false,
    cacheMode = 'api',
  }: { preferShared?: boolean; cacheMode?: 'api' | 'page' } = {},
): Promise<MoversSnapshot> {
  // Client polls can refresh an expired snapshot even if the HTML ISR is
  // still warm. Fall back to Next's cache when there is no Redis connection.
  const redis = preferShared ? getRedis() : null;
  const previous = await redis?.get<MoversSnapshot>(snapshotKey(category)).catch(() => undefined);
  const loader = cacheMode === 'page' ? getCachedPageMovers : getCachedMovers;
  const { movers, fetchedAt } = previous === undefined
    ? await loader(category)
    : await refreshMovers(category, previous, redis);
  return { movers: movers.slice(0, count), fetchedAt };
}

export async function getMovers(
  category: MoverCategory,
  count = 25,
  options?: { preferShared?: boolean; cacheMode?: 'api' | 'page' },
): Promise<Mover[]> {
  return (await getMoversSnapshot(category, count, options)).movers;
}
