import { NextResponse } from 'next/server';
import { getCompanyProfile, getKeyMetrics } from '@/lib/actions/finnhub.actions';
import { getCryptoMarketCap } from '@/lib/actions/crypto-market.actions';
import { getYahooCompanyProfile } from '@/lib/providers/yahoo-profile';
import { getYahooFundamentals } from '@/lib/providers/yahoo-fundamentals';
import { getExchangeRate } from '@/lib/paper-trading/fx';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get('symbol');

  if (!symbol) {
    return NextResponse.json({ error: 'no symbol provided' }, { status: 400 });
  }

  try {
    const unprefixed = symbol.replace(/^(BINANCE|BITSTAMP|COINBASE):/i, '');
    const isCrypto = /(?:-USD|USDT|USD)$/i.test(unprefixed) && !symbol.endsWith('=F');
    
    let marketCap = null;
    let peRatio = null;
    let eps = null;
    let dividendYield = null;
    let industry = null;
    let source = '';

    if (isCrypto) {
      const cryptoData = await getCryptoMarketCap(symbol).catch(() => null);
      if (cryptoData) {
        marketCap = cryptoData.marketCap;
        source = 'NativeExchange';
      }
    } else {
      const international = symbol.includes('.');
      const [profileResult, metricsResult, yahooResult, yahooFundamentalsResult] = await Promise.allSettled([
        international ? Promise.resolve(null) : getCompanyProfile(symbol),
        international ? Promise.resolve(null) : getKeyMetrics(symbol),
        getYahooCompanyProfile(symbol),
        international ? getYahooFundamentals(symbol) : Promise.resolve(null),
      ]);

      const profile = profileResult.status === 'fulfilled' ? profileResult.value : null;
      const metrics = metricsResult.status === 'fulfilled' ? metricsResult.value : null;
      const yahoo = yahooResult.status === 'fulfilled' ? yahooResult.value : null;
      const yahooFundamentals = yahooFundamentalsResult.status === 'fulfilled' ? yahooFundamentalsResult.value : null;
      const yahooMarketCapUsd = yahooFundamentals?.marketCap != null && yahooFundamentals.currency
        ? await getExchangeRate(yahooFundamentals.currency, 'USD')
            .then((rate) => yahooFundamentals.marketCap! * rate)
            .catch(() => null)
        : null;

      marketCap = profile?.marketCapitalization ?? yahooMarketCapUsd;
      industry = profile?.industry ?? yahoo?.industry ?? yahoo?.sector ?? null;
      peRatio = metrics?.peTTM ?? yahooFundamentals?.peRatio ?? null;
      eps = metrics?.epsTTM ?? yahooFundamentals?.eps ?? null;
      dividendYield = metrics?.dividendYieldAnnual ?? null;
      source = 'Finnhub';
    }

    if (marketCap === null && peRatio === null && eps === null && dividendYield === null) {
      return NextResponse.json(
        { data: null },
        { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } },
      );
    }

    return NextResponse.json(
      {
        data: {
          marketCap,
          peRatio,
          eps,
          dividendYield,
          asOf: new Date().toISOString(),
          fetchedAt: new Date().toISOString(),
          source,
          assetClass: isCrypto ? 'crypto' : 'stock',
          industry: isCrypto ? 'Crypto' : industry,
        },
      },
      { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } },
    );
  } catch (error) {
    console.error('[Fundamentals API] Error fetching fundamentals:', error);
    return NextResponse.json({ data: null });
  }
}
