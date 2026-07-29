import { NextResponse } from 'next/server';
import { DATAFEED_CONFIG } from '@/lib/datafeed-config';

/**
 * Provides the datafeed configuration to the TradingView charting library.
 *
 * The app's own datafeed no longer calls this — it imports DATAFEED_CONFIG
 * directly, because a network round trip for a constant sat at the head of the
 * chart's critical path: the library resolves no symbol and requests no bars
 * until `onReady` has called back. This route remains the documented UDF
 * surface, and sharing one constant keeps the two from drifting apart.
 *
 * @see https://www.tradingview.com/charting-library-docs/latest/connecting_data/UDF/#configuration-data
 */
export async function GET() {
  return NextResponse.json(DATAFEED_CONFIG, {
    headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
  });
}
