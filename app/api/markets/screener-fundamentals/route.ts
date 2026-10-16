import { NextResponse } from 'next/server';
import { getCompanyProfile, getKeyMetrics } from '@/lib/actions/finnhub.actions';
import { getCryptoMarketCap } from '@/lib/actions/crypto-market.actions';
import { mapWithConcurrency } from '@/lib/async/concurrency';
import { parseScreenerSymbols } from '@/lib/markets/screener-symbols';
import { getYahooCompanyProfile } from '@/lib/providers/yahoo-profile';
import { getYahooFundamentals } from '@/lib/providers/yahoo-fundamentals';
import { getExchangeRate } from '@/lib/paper-trading/fx';

import { isCryptoTicker } from '@/lib/markets/tracked-screener';

const MAX_SYMBOLS = 100;
const PROVIDER_CONCURRENCY = 8;
const FUNDAMENTALS_TTL_MS = 60 * 60 * 1000; // 1 hour
const NEGATIVE_TTL_MS = 5 * 60 * 1000; // 5 minutes for missing data
const MAX_CACHE_ENTRIES = 2000;

interface FundamentalsData {
  marketCap: number | null;
  peRatio: number | null;
  eps: number | null;
  dividendYield: number | null;
  industry: string | null;
  epsGrowthYoY: number | null;
}

const SERVER_FUNDAMENTALS_CACHE = new Map<string, { data: FundamentalsData | null; expiresAt: number }>();

function pruneCache(now: number) {
  if (SERVER_FUNDAMENTALS_CACHE.size <= MAX_CACHE_ENTRIES) return;
  for (const [key, entry] of SERVER_FUNDAMENTALS_CACHE.entries()) {
    if (entry.expiresAt <= now) {
      SERVER_FUNDAMENTALS_CACHE.delete(key);
    }
  }
  if (SERVER_FUNDAMENTALS_CACHE.size > MAX_CACHE_ENTRIES) {
    const excess = SERVER_FUNDAMENTALS_CACHE.size - MAX_CACHE_ENTRIES;
    let count = 0;
    for (const key of SERVER_FUNDAMENTALS_CACHE.keys()) {
      SERVER_FUNDAMENTALS_CACHE.delete(key);
      count += 1;
      if (count >= excess) break;
    }
  }
}

/** One browser request for the screener's slow-moving fundamental columns. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get('symbols') ?? '';
  const parsed = parseScreenerSymbols(raw, MAX_SYMBOLS);
  if (!parsed) {
    return NextResponse.json({ error: 'Invalid screener fundamentals request.' }, { status: 400 });
  }

  const now = Date.now();
  pruneCache(now);
  const forceRefresh = url.searchParams.has('_t');
  const symbols = parsed.filter((symbol) => !symbol.endsWith('=F'));

  const cachedEntries: [string, FundamentalsData][] = [];
  const uncachedSymbols: string[] = [];

  for (const sym of symbols) {
    const cached = SERVER_FUNDAMENTALS_CACHE.get(sym);
    if (!forceRefresh && cached && cached.expiresAt > now) {
      if (cached.data) cachedEntries.push([sym, cached.data]);
    } else {
      uncachedSymbols.push(sym);
    }
  }

  const fetchedEntries = await mapWithConcurrency(uncachedSymbols, PROVIDER_CONCURRENCY, async (symbol) => {
    if (isCryptoTicker(symbol)) {
      const crypto = await getCryptoMarketCap(symbol).catch(() => null);
      const data: FundamentalsData = {
        marketCap: crypto?.marketCap ?? null,
        peRatio: null,
        eps: null,
        epsGrowthYoY: null,
        dividendYield: null,
        industry: 'Crypto',
      };
      if (crypto) {
        SERVER_FUNDAMENTALS_CACHE.set(symbol, { data, expiresAt: now + FUNDAMENTALS_TTL_MS });
        return [symbol, data] as const;
      }
      SERVER_FUNDAMENTALS_CACHE.set(symbol, { data: null, expiresAt: now + NEGATIVE_TTL_MS });
      return [symbol, null] as const;
    }

    const international = symbol.includes('.');
    const [profileResult, metricsResult, yahooResult, yahooFundamentalsResult] = await Promise.allSettled([
      international ? Promise.resolve(null) : getCompanyProfile(symbol),
      international ? Promise.resolve(null) : getKeyMetrics(symbol),
      international ? getYahooCompanyProfile(symbol) : Promise.resolve(null),
      international ? getYahooFundamentals(symbol) : Promise.resolve(null),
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
    if (Object.values(data).some((value) => value != null)) {
      SERVER_FUNDAMENTALS_CACHE.set(symbol, { data, expiresAt: now + FUNDAMENTALS_TTL_MS });
      return [symbol, data] as const;
    }
    SERVER_FUNDAMENTALS_CACHE.set(symbol, { data: null, expiresAt: now + NEGATIVE_TTL_MS });
    return [symbol, null] as const;
  });

  const validFetched = fetchedEntries.filter((entry): entry is [string, FundamentalsData] => entry[1] !== null);
  const allEntries = [...cachedEntries, ...validFetched];

  return NextResponse.json(
    { fundamentals: Object.fromEntries(allEntries) },
    { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } },
  );
}
