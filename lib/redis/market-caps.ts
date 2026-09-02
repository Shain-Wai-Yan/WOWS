import { getCompanyProfile } from '../actions/finnhub.actions.ts';
import { mapWithConcurrency } from '../async/concurrency.ts';
import { getRedis } from './client.ts';

const CACHE_PREFIX = 'market-cap:v1:';
const CACHE_TTL_SECONDS = 24 * 60 * 60;
const MISS_TTL_SECONDS = 6 * 60 * 60;
const MAX_PROVIDER_MISSES_PER_REQUEST = 8;
const PROVIDER_CONCURRENCY = 4;
const LOCAL_CACHE_MAX_ENTRIES = 1_000;

type CacheEntry = { value: number | null; expiresAt: number };
const localCache = new Map<string, CacheEntry>();

function setLocal(symbol: string, entry: CacheEntry): void {
  localCache.delete(symbol);
  localCache.set(symbol, entry);
  while (localCache.size > LOCAL_CACHE_MAX_ENTRIES) {
    const oldest = localCache.keys().next().value as string | undefined;
    if (!oldest) break;
    localCache.delete(oldest);
  }
}

/**
 * Resolve equity market caps without restoring the former one-Finnhub-request
 * per watchlist row fan-out. Redis shares values across users/instances, null
 * results are cached too, and each cold request enriches at most eight misses.
 */
export async function getCachedMarketCaps(symbols: readonly string[]): Promise<Record<string, number>> {
  const unique = Array.from(new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean)));
  const output: Record<string, number> = {};
  const unresolved: string[] = [];
  const now = Date.now();

  for (const symbol of unique) {
    const local = localCache.get(symbol);
    if (local && local.expiresAt > now) {
      setLocal(symbol, local);
      if (local.value !== null) output[symbol] = local.value;
    } else {
      if (local) localCache.delete(symbol);
      unresolved.push(symbol);
    }
  }

  const redis = getRedis();
  const providerMisses: string[] = [];
  if (redis && unresolved.length > 0) {
    const keys = unresolved.map((symbol) => `${CACHE_PREFIX}${symbol}`);
    const values = await redis.mget<Array<number | null>>(...keys).catch(() => null);
    if (values) {
      unresolved.forEach((symbol, index) => {
        const value = values[index];
        if (typeof value === 'number') {
          const normalized = value > 0 ? value : null;
          setLocal(symbol, { value: normalized, expiresAt: now + (normalized ? CACHE_TTL_SECONDS : MISS_TTL_SECONDS) * 1000 });
          if (normalized) output[symbol] = normalized;
        } else {
          providerMisses.push(symbol);
        }
      });
    } else {
      providerMisses.push(...unresolved);
    }
  } else {
    providerMisses.push(...unresolved);
  }

  const selected = providerMisses.slice(0, MAX_PROVIDER_MISSES_PER_REQUEST);
  const fetched = await mapWithConcurrency(selected, PROVIDER_CONCURRENCY, async (symbol) => {
    const profile = await getCompanyProfile(symbol).catch(() => null);
    const value = profile?.marketCapitalization && profile.marketCapitalization > 0
      ? profile.marketCapitalization
      : null;
    const ttl = value ? CACHE_TTL_SECONDS : MISS_TTL_SECONDS;
    setLocal(symbol, { value, expiresAt: Date.now() + ttl * 1000 });
    if (redis) {
      await redis.set(`${CACHE_PREFIX}${symbol}`, value ?? 0, { ex: ttl }).catch(() => null);
    }
    return [symbol, value] as const;
  });

  for (const [symbol, value] of fetched) if (value) output[symbol] = value;
  return output;
}
