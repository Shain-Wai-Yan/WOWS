import { NextResponse } from 'next/server';

/**
 * Provides the current server time in seconds (Unix timestamp).
 * The charting library uses this to synchronize its time with the server.
 * @see https://www.tradingview.com/charting-library-docs/latest/connecting_data/UDF/#time
 */
export async function GET() {
  const now = Math.floor(Date.now() / 1000);
  return NextResponse.json(now);
}
