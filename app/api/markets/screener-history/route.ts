import { NextResponse } from 'next/server';
import { SYMBOL_UNIVERSE } from '@/lib/seo/symbol-universe';
import { WARM_RESOLUTION } from '@/lib/warm-cache/refresh';
import { readSeriesBatch } from '@/lib/warm-cache/store';
import { isWarmUsable, sliceWindow, type WarmSlice } from '@/lib/warm-cache/window';
import { parseScreenerSymbols } from '@/lib/markets/screener-symbols';
import { COMMODITY_SYMBOLS } from '@/lib/markets/commodity-futures';

const MAX_SYMBOLS = 100;
const WARM_SYMBOLS = new Set<string>([...SYMBOL_UNIVERSE, ...COMMODITY_SYMBOLS]);

/** Batch access to the completed daily candles already materialized in Turso. */
export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const symbols = parseScreenerSymbols(searchParams.get('symbols') ?? '', MAX_SYMBOLS);
  const from = Number(searchParams.get('from'));
  const to = Number(searchParams.get('to'));

  if (
    !symbols ||
    !Number.isFinite(from) ||
    !Number.isFinite(to) ||
    from <= 0 ||
    to <= from
  ) {
    return NextResponse.json({ error: 'Invalid screener history request.' }, { status: 400 });
  }

  const candidates = symbols.filter((symbol) => WARM_SYMBOLS.has(symbol));
  const warm = await readSeriesBatch(candidates, WARM_RESOLUTION);
  const series: Record<string, WarmSlice> = {};
  const now = Date.now();

  for (const symbol of candidates) {
    const stored = warm[symbol];
    if (!stored || !isWarmUsable(stored, now)) continue;
    const sliced = sliceWindow(stored.payload, from, to);
    if (sliced.s === 'ok') series[symbol] = sliced;
  }

  return NextResponse.json(
    { series },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        'X-Warm-Series': String(Object.keys(series).length),
      },
    },
  );
}
