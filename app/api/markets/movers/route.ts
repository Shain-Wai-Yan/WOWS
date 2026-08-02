import { NextResponse } from 'next/server';
import { getMovers, isMoverCategory } from '@/lib/markets/screener';

/**
 * Movers for the markets page and the crypto dashboard.
 *
 * Same-origin so the browser never talks to Yahoo directly, and cached both in
 * process (see `lib/markets/screener.ts`) and at the edge — the response is
 * identical for every visitor, so there is no reason to compute it per request.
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

  const count = Math.min(Math.max(Number(searchParams.get('count')) || 25, 1), 50);

  try {
    const movers = await getMovers(category, count);

    return NextResponse.json(
      { category, movers },
      {
        headers: {
          // `stale-while-revalidate` matters more than the max-age here: a
          // slightly stale mover list is fine, a page that blocks on an
          // upstream fetch is not.
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
        },
      },
    );
  } catch (error) {
    console.error('[markets/movers]', error);
    return NextResponse.json({ error: 'Could not load market movers.' }, { status: 502 });
  }
}
