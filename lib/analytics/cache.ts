import { OHLCV } from './types';
import { normalizeBars } from './normalize';

// Session-level memory cache for historical bars
const historyCache = new Map<string, { timestamp: number; bars: OHLCV[] }>();

/**
 * Fetch and normalize historical bars, leveraging a session-based cache.
 * Key format: {symbol}:{resolution}:{fromSec}:{toSec}
 */
export async function fetchBarsCached(symbol: string, resolution: string, fromSec: number, toSec: number): Promise<OHLCV[]> {
  const cacheKey = `${symbol}:${resolution}:${fromSec}:${toSec}`;
  const cached = historyCache.get(cacheKey);

  // Consider cache valid if fetched within the last 5 minutes (300 seconds)
  const now = Math.floor(Date.now() / 1000);
  if (cached && (now - cached.timestamp < 300)) {
    return cached.bars;
  }

  try {
    const res = await fetch(`/api/tradingview/history?symbol=${encodeURIComponent(symbol)}&resolution=${resolution}&from=${fromSec}&to=${toSec}`);
    if (!res.ok) return [];
    
    const data = await res.json();
    const normalized = normalizeBars(data);

    historyCache.set(cacheKey, { timestamp: now, bars: normalized });
    return normalized;
  } catch (err) {
    console.warn(`Error fetching bars for ${symbol}`, err);
    return [];
  }
}
