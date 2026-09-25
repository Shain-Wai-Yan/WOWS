import { NextResponse } from 'next/server';
import { queryCryptoNews } from '@/lib/market-engine/crypto-news';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const ASSET_PATTERN = /^[A-Z0-9:_/-]{1,32}$/;
const WATCHLIST_PATTERN = /^[A-Z0-9:_/-]{1,32}$/;

function boundedInteger(value: string | null, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawTab = searchParams.get('tab');
    const tab = rawTab === 'macro' || rawTab === 'your_assets' ? rawTab : 'all';
    const rawSymbol = searchParams.get('symbol')?.trim().toUpperCase() ?? '';
    if (rawSymbol && !ASSET_PATTERN.test(rawSymbol)) {
      return NextResponse.json({ error: 'Invalid symbol' }, { status: 400 });
    }
    const symbol = rawSymbol || undefined;
    const search = searchParams.get('search')?.trim().slice(0, 100) || undefined;
    const limit = boundedInteger(searchParams.get('limit'), 40, 1, 100);
    const offset = boundedInteger(searchParams.get('offset'), 0, 0, 10_000);
    const forceRefresh = searchParams.get('refresh') === '1';

    const watchlistParam = searchParams.get('watchlist');
    const watchlist = watchlistParam
      ? watchlistParam.split(',').slice(0, 50)
        .map((s) => s.trim().toUpperCase())
        .filter((item) => WATCHLIST_PATTERN.test(item))
      : [];

    const data = await queryCryptoNews({
      tab,
      symbol,
      watchlist,
      search,
      limit,
      offset,
      forceRefresh,
    });

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': forceRefresh || watchlist.length > 0
          ? 'private, no-store'
          : 'public, max-age=30, s-maxage=60, stale-while-revalidate=120',
      },
    });
  } catch (err) {
    console.error('[/api/crypto/news] Error querying news:', err);
    return NextResponse.json(
      {
        s: 'error',
        message: 'Failed to query crypto news',
        articles: [],
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
