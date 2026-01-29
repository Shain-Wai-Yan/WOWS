import { NextResponse } from 'next/server';

// Simple search proxy using Finnhub as primary source (fallbacks not implemented for search)
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('query') || '';
  const limit = parseInt(searchParams.get('limit') || '30', 10);

  if (!query) return NextResponse.json([]);

  const FINNHUB = process.env.FINNHUB_API_KEY ?? '';
  if (!FINNHUB) return NextResponse.json([]);

  try {
    const url = `https://finnhub.io/api/v1/search?q=${encodeURIComponent(query)}&token=${FINNHUB}`;
    const res = await fetch(url);
    const data = await res.json();
    const results = (data.result || []).slice(0, limit).map((r: any) => ({
      symbol: r.symbol,
      full_name: r.description ? `${r.symbol} - ${r.description}` : r.symbol,
      description: r.description || r.symbol,
      exchange: r.exchange || ''
    }));
    return NextResponse.json(results);
  } catch (e) {
    return NextResponse.json([]);
  }
}
