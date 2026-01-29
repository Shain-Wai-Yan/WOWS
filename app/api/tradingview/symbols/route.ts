import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get('symbol') || '';

  if (!symbol) return NextResponse.json({});

  // Minimal symbol info. TradingView may request more fields; extend as needed.
  const info = {
    name: symbol,
    ticker: symbol,
    description: symbol,
    type: 'stock',
    session: '24x7',
    timezone: 'Etc/UTC',
    minmov: 1,
    pricescale: 100,
    has_intraday: true,
    supported_resolutions: ['1','5','15','30','60','D','W','M']
  };

  return NextResponse.json(info);
}
