import { after, NextResponse } from 'next/server';
import { getCompanyProfile, getKeyMetrics } from '@/lib/actions/finnhub.actions';
import { getCryptoMarketCap } from '@/lib/actions/crypto-market.actions';
import { mapWithConcurrency } from '@/lib/async/concurrency';
import { parseScreenerSymbols } from '@/lib/markets/screener-symbols';
import { getYahooCompanyProfile } from '@/lib/providers/yahoo-profile';
import { getYahooFundamentals } from '@/lib/providers/yahoo-fundamentals';
import { getExchangeRate } from '@/lib/paper-trading/fx';
import { isCryptoTicker } from '@/lib/markets/tracked-screener';
import { SCREENER_CURATED_SYMBOLS } from '@/lib/markets/screener-universe';
import { createRedis } from '@/lib/redis/client';
import { TtlCache } from '@/lib/route-cache';

const MAX_SYMBOLS = 100;
const PROVIDER_CONCURRENCY = 8;
const PROCESS_PROVIDER_CONCURRENCY = 12;
const MAX_PENDING_SYMBOLS = 400;
const FUNDAMENTALS_TTL_MS = 60 * 60 * 1000; // 1 hour
const NEGATIVE_TTL_MS = 5 * 60 * 1000; // 5 minutes for missing data
const SHARED_CACHE_KEY = 'screener-fundamentals:v1';
const SHARED_CACHE_TIMEOUT_MS = 150;
const SHARED_CACHE_RETRY_MS = 10_000;
const curatedSymbols = new Set<string>(SCREENER_CURATED_SYMBOLS);

interface FundamentalsData {
  marketCap: number | null;
  peRatio: number | null;
  eps: number | null;
  dividendYield: number | null;
  industry: string | null;
  epsGrowthYoY: number | null;
}

type CacheEntry = { data: FundamentalsData | null; expiresAt: number };
const localCache = new TtlCache<CacheEntry>(2000, FUNDAMENTALS_TTL_MS);
const pending = new Map<string, Promise<CacheEntry>>();
const providerQueue: Array<() => void> = [];
let providersRunning = 0;
let sharedCacheRetryAt = 0;
let sharedClient: ReturnType<typeof createRedis> = null;

function readLocal(symbol: string) {
  const entry = localCache.get(symbol);
  return entry && entry.expiresAt > Date.now() ? entry : undefined;
}

async function runCacheCommand<T>(operation: Promise<T>): Promise<T | undefined> {
  try {
    return await operation;
  } catch {
    sharedCacheRetryAt = Date.now() + SHARED_CACHE_RETRY_MS;
    return undefined;
  }
}

async function loadFundamentals(symbol: string): Promise<FundamentalsData | null> {
  if (isCryptoTicker(symbol)) {
    const crypto = await getCryptoMarketCap(symbol).catch(() => null);
    return crypto ? {
      marketCap: crypto.marketCap ?? null,
      peRatio: null,
      eps: null,
      epsGrowthYoY: null,
      dividendYield: null,
      industry: 'Crypto',
    } : null;
  }

  const international = symbol.includes('.');
  const [profileResult, metricsResult, yahooResult, yahooFundamentalsResult] = await Promise.allSettled([
    international ? null : getCompanyProfile(symbol),
    international ? null : getKeyMetrics(symbol),
    international ? getYahooCompanyProfile(symbol) : null,
    international ? getYahooFundamentals(symbol) : null,
  ]);
  const profile = profileResult.status === 'fulfilled' ? profileResult.value : null;
  const metrics = metricsResult.status === 'fulfilled' ? metricsResult.value : null;
  const yahoo = yahooResult.status === 'fulfilled' ? yahooResult.value : null;
  const yahooFundamentals = yahooFundamentalsResult.status === 'fulfilled' ? yahooFundamentalsResult.value : null;
  const fallback = profile || international ? yahoo : await getYahooCompanyProfile(symbol);
  const yahooMarketCapUsd = yahooFundamentals?.marketCap != null && yahooFundamentals.currency
    ? await getExchangeRate(yahooFundamentals.currency, 'USD')
        .then((rate) => yahooFundamentals.marketCap! * rate)
        .catch(() => null)
    : null;
  const data: FundamentalsData = {
    marketCap: profile?.marketCapitalization ?? yahooMarketCapUsd,
    peRatio: metrics?.peTTM ?? yahooFundamentals?.peRatio ?? null,
    eps: metrics?.epsTTM ?? yahooFundamentals?.eps ?? null,
    dividendYield: metrics?.dividendYieldAnnual ?? null,
    industry: profile?.industry ?? fallback?.industry ?? fallback?.sector ?? null,
    epsGrowthYoY: metrics?.epsGrowthYoY ?? yahooFundamentals?.epsGrowthYoY ?? null,
  };
  return Object.values(data).some((value) => value != null) ? data : null;
}

function refreshSymbol(symbol: string): Promise<CacheEntry> {
  // Each symbol may start two upstream calls. Share the limit across requests.
  const request = new Promise<FundamentalsData | null>((resolve, reject) => {
    const start = () => {
      providersRunning++;
      void loadFundamentals(symbol).then(resolve, reject).finally(() => {
        providersRunning--;
        providerQueue.shift()?.();
      });
    };
    if (providersRunning < PROCESS_PROVIDER_CONCURRENCY) start();
    else providerQueue.push(start);
  }).then((data) => {
    const entry = { data, expiresAt: Date.now() + (data ? FUNDAMENTALS_TTL_MS : NEGATIVE_TTL_MS) };
    localCache.set(symbol, entry);
    return entry;
  }).finally(() => pending.delete(symbol));
  pending.set(symbol, request);
  return request;
}

/** One browser request for the screener's slow-moving fundamental columns. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsed = parseScreenerSymbols(searchParams.get('symbols') ?? '', MAX_SYMBOLS);
  if (!parsed) {
    return NextResponse.json({ error: 'Invalid screener fundamentals request.' }, { status: 400 });
  }

  const forceRefresh = searchParams.has('_t');
  const symbols = parsed.filter((symbol) => !symbol.endsWith('=F'));
  const entries = new Map<string, CacheEntry>();
  if (!forceRefresh) {
    for (const symbol of symbols) {
      const entry = readLocal(symbol);
      if (entry) entries.set(symbol, entry);
    }
  }
  const unresolved = symbols.filter((symbol) => !entries.has(symbol));
  // Fixed membership keeps the shared hash bounded, including negative entries.
  // User-added symbols still use the same providers and process-local cache.
  const sharedSymbols = unresolved.filter((symbol) => curatedSymbols.has(symbol));
  const redis = sharedSymbols.length ? (sharedClient ??= createRedis({
    signal: () => AbortSignal.timeout(SHARED_CACHE_TIMEOUT_MS),
    retry: false,
  })) : null;
  if (redis && !forceRefresh && Date.now() >= sharedCacheRetryAt) {
    const shared = await runCacheCommand(redis.hmget<Record<string, CacheEntry>>(SHARED_CACHE_KEY, ...sharedSymbols));
    const now = Date.now();
    for (const symbol of sharedSymbols) {
      const local = readLocal(symbol);
      const entry = local ?? shared?.[symbol];
      if (entry && entry.expiresAt > now && entry.data !== undefined) {
        entries.set(symbol, entry);
        if (!local) localCache.set(symbol, entry);
      }
    }
  }

  const updates: Record<string, CacheEntry> = {};
  await mapWithConcurrency(unresolved.filter((symbol) => !entries.has(symbol)), PROVIDER_CONCURRENCY, async (symbol) => {
    const local = forceRefresh ? undefined : readLocal(symbol);
    const inFlight = pending.get(symbol);
    if (!local && !inFlight && pending.size >= MAX_PENDING_SYMBOLS) return;
    const entry = local ?? await (inFlight ?? refreshSymbol(symbol));
    entries.set(symbol, entry);
    if (!local && !inFlight && redis && curatedSymbols.has(symbol)) updates[symbol] = entry;
  });
  if (redis && Date.now() >= sharedCacheRetryAt && Object.keys(updates).length) {
    after(async () => {
      if (Date.now() < sharedCacheRetryAt) return;
      // Another request may have refreshed a symbol before this write ran.
      for (const [symbol, entry] of Object.entries(updates)) {
        if (readLocal(symbol) !== entry) delete updates[symbol];
      }
      if (!Object.keys(updates).length) return;
      await runCacheCommand(redis.hset(SHARED_CACHE_KEY, updates));
    });
  }

  const fundamentals = Object.fromEntries(symbols.flatMap((symbol) => {
    const data = entries.get(symbol)?.data;
    return data ? [[symbol, data]] : [];
  }));
  const cacheControl = forceRefresh || !Object.keys(fundamentals).length
    ? 'no-store'
    : Object.keys(fundamentals).length < symbols.length
      ? 'public, s-maxage=60'
      : 'public, s-maxage=3600, stale-while-revalidate=86400';
  return NextResponse.json({ fundamentals }, { headers: { 'Cache-Control': cacheControl } });
}
