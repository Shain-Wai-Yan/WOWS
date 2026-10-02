import { NextResponse } from 'next/server';
import {
  ensureQuoteFxReady,
  fxRateToUsd,
} from '@/lib/market-engine/crypto-market-pulse';

export const dynamic = 'force-dynamic';

const ALLOWED_QUOTES = new Set([
  'USD', 'USDT', 'USDC', 'FDUSD', 'DAI', 'PYUSD',
  'EUR', 'GBP', 'AUD', 'CAD', 'CHF', 'JPY',
]);

export async function GET(request: Request) {
  const quote = new URL(request.url).searchParams.get('quote')?.trim().toUpperCase() ?? '';
  if (!ALLOWED_QUOTES.has(quote)) {
    return NextResponse.json({ error: 'Unsupported quote currency' }, {
      status: 400,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  let rate = fxRateToUsd(quote);
  if (rate === null) {
    await ensureQuoteFxReady(quote);
    rate = fxRateToUsd(quote);
  }
  if (rate === null) {
    return NextResponse.json({ error: 'FX observation unavailable' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  return NextResponse.json({ quote, rate, updatedAt: Date.now() }, {
    headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=30' },
  });
}
