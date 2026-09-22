import { NextResponse } from 'next/server';
import { getCompanyProfile, getKeyMetrics } from '@/lib/actions/finnhub.actions';
import { getCryptoMarketCap } from '@/lib/actions/coingecko.actions';
import { mapWithConcurrency } from '@/lib/async/concurrency';
import { parseScreenerSymbols } from '@/lib/markets/screener-symbols';
import { getYahooCompanyProfile } from '@/lib/providers/yahoo-profile';
import { getYahooFundamentals } from '@/lib/providers/yahoo-fundamentals';
import { getExchangeRate } from '@/lib/paper-trading/fx';

const MAX_SYMBOLS = 100;
const PROVIDER_CONCURRENCY = 8;

function isCryptoTicker(symbol: string): boolean {
  const value = symbol.replace(/^(BINANCE|BITSTAMP|COINBASE):/i, '');
  return /(?:-USD|USDT|USD)$/i.test(value) && !value.endsWith('=F');
}

/** One browser request for the screener's slow-moving fundamental columns. */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get('symbols') ?? '';
  const parsed = parseScreenerSymbols(raw, MAX_SYMBOLS);
  if (!parsed) {
    return NextResponse.json({ error: 'Invalid screener fundamentals request.' }, { status: 400 });
  }

  const symbols = parsed.filter((symbol) => !symbol.endsWith('=F'));
  const entries = await mapWithConcurrency(symbols, PROVIDER_CONCURRENCY, async (symbol) => {
    if (isCryptoTicker(symbol)) {
      const crypto = await getCryptoMarketCap(symbol).catch(() => null);
      return [symbol, crypto ? {
        marketCap: crypto.marketCap ?? null,
        peRatio: null,
        eps: null,
        dividendYield: null,
        industry: 'Crypto',
      } : null] as const;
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
    const data = {
      marketCap: profile?.marketCapitalization ?? yahooMarketCapUsd,
      peRatio: metrics?.peTTM ?? yahooFundamentals?.peRatio ?? null,
      eps: metrics?.epsTTM ?? yahooFundamentals?.eps ?? null,
      dividendYield: metrics?.dividendYieldAnnual ?? null,
      industry: profile?.industry ?? fallback?.industry ?? fallback?.sector ?? null,
    };
    return [symbol, Object.values(data).some((value) => value != null) ? data : null] as const;
  });

  return NextResponse.json(
    { fundamentals: Object.fromEntries(entries.filter((entry) => entry[1] !== null)) },
    { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } },
  );
}
