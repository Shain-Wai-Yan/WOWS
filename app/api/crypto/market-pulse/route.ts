import { NextResponse } from 'next/server';
import { getCryptoMarketPulse } from '@/lib/market-engine/crypto-market-pulse';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await getCryptoMarketPulse();
    return NextResponse.json(
      { s: 'ok', data },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
        },
      }
    );
  } catch (error) {
    console.error('[API /crypto/market-pulse] Failed:', error);
    return NextResponse.json(
      { s: 'error', errmsg: 'Market data is temporarily unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
