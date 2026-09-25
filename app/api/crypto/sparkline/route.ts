import { NextResponse } from 'next/server';
import type { CryptoVenue } from '@/lib/market-engine/types';
import {
  SPARKLINE_WINDOWS,
  closeSeries,
  parseSparklineRequest,
  type CandlePoint,
  type SparklineWindowName,
} from '@/lib/market-engine/sparkline-history';

export const dynamic = 'force-dynamic';

const CACHE_TTL_MS = 5 * 60_000;
const MAX_CACHE_ENTRIES = 500;
interface CandleSeries {
  points: number[];
  venue: CryptoVenue;
  quote: string;
}

const cache = new Map<string, { expiresAt: number; series: CandleSeries }>();
const pending = new Map<string, Promise<CandleSeries | null>>();

function validPoint(timestamp: unknown, close: unknown): CandlePoint | null {
  const ts = Number(timestamp);
  const value = Number(close);
  if (!Number.isFinite(ts) || !Number.isFinite(value) || ts <= 0 || value <= 0) return null;
  return [ts, value];
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'WOWS-Sparkline/1.0' },
    signal: AbortSignal.timeout(3_500),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`upstream HTTP ${response.status}`);
  return response.json() as Promise<unknown>;
}

async function fetchVenuePoints(
  venue: CryptoVenue,
  base: string,
  quote: string,
  windowName: SparklineWindowName,
): Promise<number[]> {
  const config = SPARKLINE_WINDOWS[windowName];
  const compactPair = `${base}${quote}`;
  const dashedPair = `${base}-${quote}`;
  let rows: unknown[] = [];
  let points: CandlePoint[] = [];

  if (venue === 'binance') {
    const data = await fetchJson(
      `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(compactPair)}&interval=${config.binance}&limit=${config.limit}`,
    );
    rows = Array.isArray(data) ? data : [];
    points = rows.flatMap((row) => {
      if (!Array.isArray(row)) return [];
      const point = validPoint(row[0], row[4]);
      return point ? [point] : [];
    });
  } else if (venue === 'okx') {
    const data = await fetchJson(
      `https://www.okx.com/api/v5/market/candles?instId=${encodeURIComponent(dashedPair)}&bar=${config.okx}&limit=${config.limit}`,
    );
    rows = typeof data === 'object' && data !== null && Array.isArray((data as { data?: unknown }).data)
      ? (data as { data: unknown[] }).data
      : [];
    points = rows.flatMap((row) => {
      if (!Array.isArray(row)) return [];
      const point = validPoint(row[0], row[4]);
      return point ? [point] : [];
    });
  } else if (venue === 'bybit') {
    const data = await fetchJson(
      `https://api.bybit.com/v5/market/kline?category=spot&symbol=${encodeURIComponent(compactPair)}&interval=${config.bybit}&limit=${config.limit}`,
    );
    const result = typeof data === 'object' && data !== null ? (data as { result?: unknown }).result : null;
    rows = typeof result === 'object' && result !== null && Array.isArray((result as { list?: unknown }).list)
      ? (result as { list: unknown[] }).list
      : [];
    points = rows.flatMap((row) => {
      if (!Array.isArray(row)) return [];
      const point = validPoint(row[0], row[4]);
      return point ? [point] : [];
    });
  } else if (venue === 'bitget') {
    const data = await fetchJson(
      `https://api.bitget.com/api/v2/spot/market/candles?symbol=${encodeURIComponent(compactPair)}&granularity=${config.bitget}&limit=${config.limit}`,
    );
    rows = typeof data === 'object' && data !== null && Array.isArray((data as { data?: unknown }).data)
      ? (data as { data: unknown[] }).data
      : [];
    points = rows.flatMap((row) => {
      if (!Array.isArray(row)) return [];
      const point = validPoint(row[0], row[4]);
      return point ? [point] : [];
    });
  } else if (venue === 'kraken') {
    const sinceSeconds = Math.floor(Date.now() / 1000) - config.kraken * 60 * (config.limit + 2);
    const data = await fetchJson(
      `https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(compactPair)}&interval=${config.kraken}&since=${sinceSeconds}`,
    );
    const result = typeof data === 'object' && data !== null ? (data as { result?: unknown }).result : null;
    if (typeof result === 'object' && result !== null) {
      const candleRows = Object.entries(result as Record<string, unknown>)
        .find(([key, value]) => key !== 'last' && Array.isArray(value))?.[1];
      rows = Array.isArray(candleRows) ? candleRows : [];
    }
    points = rows.flatMap((row) => {
      if (!Array.isArray(row)) return [];
      const point = validPoint(Number(row[0]) * 1000, row[4]);
      return point ? [point] : [];
    });
  }

  return closeSeries(points, config.limit);
}

const ALL_VENUES: CryptoVenue[] = ['binance', 'bybit', 'okx', 'bitget', 'kraken'];

async function fetchWithFallback(
  primaryVenue: CryptoVenue,
  base: string,
  primaryQuote: string,
  windowName: SparklineWindowName,
): Promise<CandleSeries | null> {
  // 1. Try primary venue with requested quote
  try {
    const pts = await fetchVenuePoints(primaryVenue, base, primaryQuote, windowName);
    if (pts.length >= 2) return { points: pts, venue: primaryVenue, quote: primaryQuote };
  } catch {}

  // 2. Try primary venue with alternative stablecoin quote (USDT / USDC)
  const altQuotes = primaryQuote === 'USDT' ? ['USDC'] : ['USDT', 'USDC'];
  for (const q of altQuotes) {
    if (q === primaryQuote) continue;
    try {
      const pts = await fetchVenuePoints(primaryVenue, base, q, windowName);
      if (pts.length >= 2) return { points: pts, venue: primaryVenue, quote: q };
    } catch {}
  }

  // 3. Fallback to another listed venue if that pair is unavailable on primary
  const fallbackVenues = ALL_VENUES.filter((v) => v !== primaryVenue);
  for (const v of fallbackVenues) {
    const quotesToTry = [primaryQuote, ...altQuotes.filter((q) => q !== primaryQuote)];
    for (const q of quotesToTry) {
      try {
        const pts = await fetchVenuePoints(v, base, q, windowName);
        if (pts.length >= 2) return { points: pts, venue: v, quote: q };
      } catch {}
    }
  }

  return null;
}

export async function GET(request: Request) {
  const parsed = parseSparklineRequest(request.url);
  if (!parsed) return NextResponse.json({ error: 'Invalid sparkline request' }, { status: 400 });
  const { venue, base, quote, windowName } = parsed;
  const cacheKey = `${venue}:${base}:${quote}:${windowName}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    if (cached.expiresAt > Date.now()) {
      // Re-insert to promote to most-recently used (true LRU)
      cache.delete(cacheKey);
      cache.set(cacheKey, cached);
      return NextResponse.json(cached.series, {
        headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' },
      });
    }
    cache.delete(cacheKey);
  }

  try {
    let request = pending.get(cacheKey);
    if (!request) {
      request = fetchWithFallback(venue, base, quote, windowName).finally(() => {
        pending.delete(cacheKey);
      });
      pending.set(cacheKey, request);
    }
    const series = await request;
    if (!series || series.points.length < 2) {
      return NextResponse.json({ error: 'Candle history unavailable' }, { status: 404 });
    }
    cache.delete(cacheKey);
    cache.set(cacheKey, { series, expiresAt: Date.now() + CACHE_TTL_MS });
    while (cache.size > MAX_CACHE_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
    return NextResponse.json(series, {
      headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' },
    });
  } catch {
    return NextResponse.json(
      { error: 'Candle history temporarily unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
