import { NextResponse } from 'next/server';
import { getMoversSnapshot } from '@/lib/markets/movers';
import { isMoverCategory, MOVERS_REFRESH_SECONDS } from '@/lib/markets/screener';

/**
 * Movers for the markets page and the crypto dashboard.
 *
 * Shares the page's server-side snapshot and caches successful responses at the CDN.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get('category');

  if (!isMoverCategory(category)) {
    return NextResponse.json(
      { error: 'Unknown category. Use gainers, losers, actives or crypto.' },
      { status: 400 },
    );
  }

  const count = Math.floor(Math.min(Math.max(Number(searchParams.get('count')) || 25, 1), 50));

  try {
    const snapshot = await getMoversSnapshot(category, count, { preferShared: true });
    const ageSeconds = Math.max(0, Math.ceil((Date.now() - Date.parse(snapshot.fetchedAt)) / 1_000));
    const remaining = Math.max(0, MOVERS_REFRESH_SECONDS - ageSeconds);
    // Cache against the snapshot's original expiry. Use a short retry
    // interval when a provider outage leaves us serving the last good data.
    const maxAge = remaining || 15;

    return NextResponse.json(
      { category, ...snapshot },
      {
        headers: {
          'Cache-Control': `public, s-maxage=${maxAge}${remaining ? ', stale-while-revalidate=30' : ''}`,
        },
      },
    );
  } catch (error) {
    console.error('[markets/movers]', error);
    return NextResponse.json({ error: 'Could not load market movers.' }, { status: 502 });
  }
}
