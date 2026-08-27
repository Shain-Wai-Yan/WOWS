import { NextResponse } from 'next/server';
import { getCompanyProfile, getKeyMetrics } from '@/lib/actions/finnhub.actions';
import { getCryptoMarketCap } from '@/lib/actions/coingecko.actions';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get('symbol');

  if (!symbol) {
    return NextResponse.json({ error: 'no symbol provided' }, { status: 400 });
  }

  try {
    const isCrypto = symbol.startsWith('BINANCE:') || symbol.startsWith('BITSTAMP:') || symbol.startsWith('COINBASE:') || symbol.endsWith('-USD');
    
    let marketCap = null;
    let peRatio = null;
    let eps = null;
    let dividendYield = null;
    let source = '';

    if (isCrypto) {
      const cryptoData = await getCryptoMarketCap(symbol).catch(() => null);
      if (cryptoData) {
        marketCap = cryptoData.marketCap;
        source = 'CoinGecko';
      }
    } else {
      const [profileResult, metricsResult] = await Promise.allSettled([
        getCompanyProfile(symbol),
        getKeyMetrics(symbol)
      ]);

      const profile = profileResult.status === 'fulfilled' ? profileResult.value : null;
      const metrics = metricsResult.status === 'fulfilled' ? metricsResult.value : null;

      marketCap = profile?.marketCapitalization ?? null;
      peRatio = metrics?.peTTM ?? null;
      eps = metrics?.epsTTM ?? null;
      dividendYield = metrics?.dividendYieldAnnual ?? null;
      source = 'Finnhub';
    }

    if (marketCap === null && peRatio === null && eps === null && dividendYield === null) {
      return NextResponse.json({ data: null });
    }

    return NextResponse.json({
      data: {
        marketCap,
        peRatio,
        eps,
        dividendYield,
        asOf: new Date().toISOString(),
        fetchedAt: new Date().toISOString(),
        source,
        assetClass: isCrypto ? 'crypto' : 'stock',
      }
    });
  } catch (error) {
    console.error('[Fundamentals API] Error fetching fundamentals:', error);
    return NextResponse.json({ data: null });
  }
}
