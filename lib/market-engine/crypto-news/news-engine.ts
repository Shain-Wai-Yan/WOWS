import type { NormalizedCryptoNews, NewsQueryOptions, NewsQueryResponse } from './types.ts';
import { readCryptoNewsSnapshot } from './storage.ts';
import { state } from '../crypto-pulse/state.ts';

const CACHE_TTL_MS = 60_000;
const FORCE_READ_COOLDOWN_MS = 15_000;
let lastGood: NormalizedCryptoNews[] = [];
let lastReadAt = Number.NEGATIVE_INFINITY;
let reading: Promise<NormalizedCryptoNews[]> | undefined;

/** Compatibility name: refreshes the stored read cache, never the providers. */
export async function refreshNewsEngine(force = false): Promise<NormalizedCryptoNews[]> {
  const age = Date.now() - lastReadAt;
  if (age < (force ? FORCE_READ_COOLDOWN_MS : CACHE_TTL_MS)) return lastGood;
  if (reading) return reading;
  reading = (async () => {
    const snapshot = await readCryptoNewsSnapshot().catch(() => null);
    if (snapshot?.articles.length) lastGood = snapshot.articles;
    lastReadAt = Date.now();
    return lastGood;
  })();
  try { return await reading; }
  finally { reading = undefined; }
}

export function normalizeNewsAsset(symbol: string): string {
  const base = symbol.trim().toUpperCase().replace(/^[A-Z0-9]+:/, '').replace(/[-/_]/g, '');
  return base.replace(/USDT$|USDC$|USD$/i, '') || base;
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

  const userSymbols = new Set(watchlist.slice(0, 50).map(normalizeNewsAsset).filter(Boolean));

  // Use existing fresh pulse state only. News reads never start a market scan.
  const enrichedArticles = allArticles.map((art) => {
      let mentionsCount = 0;
      if (userSymbols.size > 0) {
        for (const rel of art.relatedAssets) {
          if (userSymbols.has(rel)) mentionsCount++;
        }
      }

      const priceChange = art.primaryAsset
        ? (Date.now() < state.cacheExpiresAt ? state.compositesByBase?.get(art.primaryAsset)?.change24h : null) ?? null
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
  const defaultPairs = new Set(['BTC', 'ETH', 'SOL']);
  const matchesYourAssets = (article: NormalizedCryptoNews) => userSymbols.size > 0
    ? (article.mentionsCount ?? 0) > 0
    : Boolean((article.primaryAsset && defaultPairs.has(article.primaryAsset))
      || article.relatedAssets.some((asset) => defaultPairs.has(asset)));

  for (const art of enrichedArticles) {
    if (art.categories.includes('MACRO') || art.categories.includes('CRYPTO_POLICY')) {
      macroCount++;
    }
    if (matchesYourAssets(art)) {
      yourAssetsCount++;
    }
  }

  // Filter based on requested parameters
  let filtered = enrichedArticles;

  // 1. Symbol filter (e.g. on /crypto/BTC or /crypto/BTC-USDT or BINANCE:BTCUSDT)
  if (symbol) {
    const cleanSym = normalizeNewsAsset(symbol);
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
    filtered = filtered.filter(matchesYourAssets);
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
  const safeOffset = Number.isFinite(offset) ? Math.min(10_000, Math.max(0, Math.floor(offset))) : 0;
  const safeLimit = Number.isFinite(limit) ? Math.min(100, Math.max(1, Math.floor(limit))) : 40;
  const paged = filtered.slice(safeOffset, safeOffset + safeLimit);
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
