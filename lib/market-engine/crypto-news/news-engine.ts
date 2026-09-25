import type {
  NormalizedCryptoNews,
  NewsQueryOptions,
  NewsQueryResponse,
} from './types.ts';
import { fetchFinnhubCryptoNews } from './adapters/finnhub-adapter.ts';
import { fetchPublisherFeeds } from './adapters/publisher-feed-adapter.ts';
import { normalizeRawItem, type NormalizedIntermediate } from './normalizer.ts';
import { deduplicateAndClusterArticles } from './clusterer.ts';
import { getCryptoMarketPulse } from '../crypto-pulse/aggregator.ts';
import { state } from '../crypto-pulse/state.ts';

// In-memory archive that continuously accumulates articles as WOWS runs
const MAX_ARCHIVE_SIZE = 600;
let archive: NormalizedIntermediate[] = [];
let clusteredCache: NormalizedCryptoNews[] = [];
let lastFetchTime = 0;
const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes background refresh interval
const MANUAL_REFRESH_COOLDOWN_MS = 15_000;
let refreshPromise: Promise<NormalizedCryptoNews[]> | null = null;

/**
 * Ingests from providers, normalizes, appends to growing archive, and re-clusters
 */
export async function refreshNewsEngine(force = false): Promise<NormalizedCryptoNews[]> {
  const now = Date.now();
  const cacheAge = lastFetchTime > 0 ? now - lastFetchTime : Number.POSITIVE_INFINITY;
  const shouldForce = force && cacheAge >= MANUAL_REFRESH_COOLDOWN_MS;
  if (!shouldForce && cacheAge < CACHE_TTL_MS && clusteredCache.length > 0) {
    return clusteredCache;
  }

  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
    // 1. Ingest concurrently from primary API + supplemental feeds
    const [finnhubItems, publisherItems] = await Promise.all([
      fetchFinnhubCryptoNews().catch((err) => {
        console.warn('[NewsEngine] Finnhub fetch error:', err);
        return [];
      }),
      fetchPublisherFeeds().catch((err) => {
        console.warn('[NewsEngine] Publisher feeds fetch error:', err);
        return [];
      }),
    ]);

    const combinedRaw = [...finnhubItems, ...publisherItems];

    // 2. Normalize raw items
    const normalizedNew = combinedRaw
      .map(normalizeRawItem)
      .filter((item) => item.title.length > 0 && item.canonicalUrl.length > 0);

    // 3. Accumulate into archive (dedupe by ID against existing archive)
    const existingIds = new Set(archive.map((a) => a.id));
    for (const item of normalizedNew) {
      if (!existingIds.has(item.id)) {
        archive.push(item);
        existingIds.add(item.id);
      }
    }

    // Keep archive sorted and bounded
    archive.sort((a, b) => b.publishedAt - a.publishedAt);
    if (archive.length > MAX_ARCHIVE_SIZE) {
      archive = archive.slice(0, MAX_ARCHIVE_SIZE);
    }

    // 4. Cluster all articles in the archive
    clusteredCache = deduplicateAndClusterArticles(archive);
    lastFetchTime = Date.now();
    } catch (err) {
      console.error('[NewsEngine] Refresh error:', err);
    }
    return clusteredCache;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

/**
 * Queries the WOWS Crypto News Engine with filters, watchlist matching, and search
 */
export async function queryCryptoNews(
  options: NewsQueryOptions = {}
): Promise<NewsQueryResponse> {
  const {
    tab = 'all',
    symbol,
    watchlist = [],
    search,
    limit = 40,
    offset = 0,
    forceRefresh = false,
  } = options;

  const allArticles = await refreshNewsEngine(forceRefresh);

  // Normalize user's watchlist symbols
  const userSymbols = new Set(
    watchlist.map((s) => s.trim().toUpperCase()
      .replace(/^[A-Z0-9]+:/, '')
      .replace(/[-/_]/g, '')
      .replace(/USDT$|USDC$|USD$/i, ''))
  );

  if (!state.compositesByBase || state.compositesByBase.size === 0) {
    await getCryptoMarketPulse().catch(() => null);
  }

  // Annotate articles with live price and user pair mentions
  const enrichedArticles = allArticles.map((art) => {
      let mentionsCount = 0;
      if (userSymbols.size > 0) {
        for (const rel of art.relatedAssets) {
          if (userSymbols.has(rel)) mentionsCount++;
        }
      }

      const priceChange = art.primaryAsset
        ? state.compositesByBase?.get(art.primaryAsset)?.change24h ?? null
        : null;

      return {
        ...art,
        primaryAssetChange: priceChange,
        mentionsCount,
      };
    });

  // Compute category tab totals
  let macroCount = 0;
  let yourAssetsCount = 0;

  for (const art of enrichedArticles) {
    if (art.categories.includes('MACRO') || art.categories.includes('CRYPTO_POLICY')) {
      macroCount++;
    }
    if (art.mentionsCount && art.mentionsCount > 0) {
      yourAssetsCount++;
    }
  }

  // Filter based on requested parameters
  let filtered = enrichedArticles;

  // 1. Symbol filter (e.g. on /crypto/BTC or /crypto/BTC-USDT or BINANCE:BTCUSDT)
  if (symbol) {
    let cleanSym = symbol.trim().toUpperCase().replace(/^[A-Z0-9]+:/, '');
    const stripped = cleanSym.replace(/[-/_]/g, '').replace(/USDT$|USD$|USDC$/i, '');
    cleanSym = stripped || cleanSym.replace(/[-/_]/g, '');
    filtered = filtered.filter(
      (a) => a.primaryAsset === cleanSym || a.relatedAssets.includes(cleanSym)
    );
  }

  // 2. Tab filter
  if (tab === 'macro') {
    filtered = filtered.filter(
      (a) => a.categories.includes('MACRO') || a.categories.includes('CRYPTO_POLICY')
    );
  } else if (tab === 'your_assets') {
    if (userSymbols.size > 0) {
      filtered = filtered.filter((a) => (a.mentionsCount ?? 0) > 0);
    } else {
      // If user has no watchlist items yet, fall back to top liquid pairs (BTC, ETH, SOL)
      const defaultPairs = new Set(['BTC', 'ETH', 'SOL']);
      filtered = filtered.filter(
        (a) =>
          (a.primaryAsset && defaultPairs.has(a.primaryAsset)) ||
          a.relatedAssets.some((r) => defaultPairs.has(r))
      );
    }
  }

  // 3. Search query filter
  if (search && search.trim().length > 0) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        (a.primaryAsset && a.primaryAsset.toLowerCase().includes(q)) ||
        a.relatedAssets.some((r) => r.toLowerCase().includes(q)) ||
        a.source.toLowerCase().includes(q)
    );
  }

  const total = filtered.length;
  const paged = filtered.slice(offset, offset + limit);
  const latestPublishedAt = enrichedArticles.length > 0
    ? enrichedArticles.reduce((latest, article) => Math.max(latest, article.publishedAt), 0)
    : null;

  return {
    s: 'ok',
    total,
    returned: paged.length,
    articles: paged,
    macroCount,
    yourAssetsCount,
    allCount: enrichedArticles.length,
    timestamp: Date.now(),
    latestPublishedAt,
  };
}
