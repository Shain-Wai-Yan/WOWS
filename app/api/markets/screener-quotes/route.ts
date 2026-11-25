import { NextResponse } from 'next/server';
import { getQuotesForSymbols } from '@/lib/paper-trading/pricing';
import type { AssetType } from '@/lib/paper-trading/engine';
import { parseScreenerSymbols } from '@/lib/markets/screener-symbols';

const MAX_SYMBOLS = 100;

function assetTypeFor(symbol: string): AssetType {
  const unprefixed = symbol.replace(/^(BINANCE|BITSTAMP|COINBASE):/, '');
  return /(?:USDT|USD)$/.test(unprefixed) ? 'crypto' : 'stock';
}

/**
 * Fast quote stage for the tracked-symbol screener.
 *
 * getQuotesForSymbols sends eligible US equities through Alpaca's bulk
 * snapshots endpoint, then uses the bounded Yahoo fallback only for Alpaca
 * misses, international listings and crypto. Technical history is deliberately
 * kept out of this route so the overview does not wait for hundreds of bars.
 */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get('symbols') ?? '';
  const symbols = parseScreenerSymbols(raw, MAX_SYMBOLS);

  if (!symbols) {
    return NextResponse.json(
      { error: `Provide between 1 and ${MAX_SYMBOLS} valid symbols.` },
      { status: 400 },
    );
  }

  try {
    const quotes = await getQuotesForSymbols(symbols.map((symbol) => ({
      symbol,
      assetType: assetTypeFor(symbol),
    })));

    return NextResponse.json(
      { quotes },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=90',
          ...(process.env.WOWS_SAMPLE_MARKET_DATA === '1' ? { 'X-WOWS-Market-Data': 'sample' } : {}),
        },
      },
    );
  } catch (error) {
    console.error('[markets/screener-quotes]', error);
    return NextResponse.json({ error: 'Could not load screener quotes.' }, { status: 502 });
  }
}
