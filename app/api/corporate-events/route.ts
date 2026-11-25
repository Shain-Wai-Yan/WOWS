import { NextResponse } from 'next/server';
import { getCorporateEvents } from '@/lib/markets/corporate-events';
import { supportsCorporateEvents } from '@/lib/corporate-events';

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const symbol = (params.get('symbol') ?? '').trim().toUpperCase();
  const now = new Date();
  const from = params.get('from') ?? now.toISOString().slice(0, 10);
  const future = new Date(now.getTime() + 90 * 86_400_000).toISOString().slice(0, 10);
  const to = params.get('to') ?? future;
  const isStockSymbol = /^[A-Z0-9:.-]{1,30}$/i.test(symbol);
  const isFuturesSymbol = /^[A-Z0-9:.-]{1,28}=F$/i.test(symbol);
  if ((!isStockSymbol && !isFuturesSymbol) || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return NextResponse.json({ available: false, events: [], fetchedAt: now.toISOString() }, { status: 400 });
  }
  if (!supportsCorporateEvents(symbol)) {
    return NextResponse.json({
      available: false,
      events: [],
      fetchedAt: now.toISOString(),
    });
  }
  const result = await getCorporateEvents(symbol, from, to);
  return NextResponse.json(result, { headers: { 'Cache-Control': result.available ? 'public, s-maxage=21600, stale-while-revalidate=86400' : 'no-store' } });
}
