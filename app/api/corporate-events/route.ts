import { NextResponse } from 'next/server';
import { getCorporateEvents } from '@/lib/actions/finnhub.actions';

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const symbol = params.get('symbol') ?? '';
  const now = new Date();
  const from = params.get('from') ?? now.toISOString().slice(0, 10);
  const future = new Date(now.getTime() + 90 * 86_400_000).toISOString().slice(0, 10);
  const to = params.get('to') ?? future;
  if (!/^[A-Z0-9:.-]{1,30}$/i.test(symbol) || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return NextResponse.json({ available: false, events: [], fetchedAt: now.toISOString() }, { status: 400 });
  }
  const result = await getCorporateEvents(symbol, from, to);
  return NextResponse.json(result, { headers: { 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400' } });
}
