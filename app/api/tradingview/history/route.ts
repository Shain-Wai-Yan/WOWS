/* eslint-disable @typescript-eslint/no-explicit-any -- normalizes untyped JSON from external market-data APIs */
import { NextResponse } from 'next/server';
import { chunkSpans, isOneMinute, MAX_PARALLEL_CHUNKS, parseHistoryWindow } from '@/lib/history-chunks';
import { SYMBOL_UNIVERSE } from '@/lib/seo/symbol-universe';
import { WARM_RESOLUTION } from '@/lib/warm-cache/refresh';
import { readSeries } from '@/lib/warm-cache/store';
import { isWarmUsable, sliceWindow } from '@/lib/warm-cache/window';
import {
  fetchFromYahoo,
  isCircuitOpen,
  mapResolution,
  normalizeBars,
  recordProviderFailure,
  recordProviderSuccess,
  type BarData,
  type ResolutionMaps,
} from '@/lib/providers/yahoo-history';
import { detectCryptoVenueAndSymbol } from '@/lib/stream/symbols';
import { isCryptoVenue } from '@/lib/market-engine/types';
import { resolveMarketSymbol } from '@/lib/market-engine/market-resolver';
import { fetchVenueHistory } from '@/lib/providers/venue-history';

/**
 * ============================================================================
 * PRODUCTION-GRADE HISTORY ENDPOINT (V5 - FIXED)
 * ============================================================================
 * Enterprise-ready candlestick data with:
 * - Provider waterfall (crypto: Binance → Yahoo; stocks: Yahoo → Polygon)
 * - Per-provider specialized normalization
 * - Sliding window in-memory cache (TTL + LRU)
 * - Automatic data validation & deduplication
 * - Circuit breaker for failed providers
 * - Comprehensive logging & monitoring hooks
 * ============================================================================
 */

// ── CACHING & CIRCUIT BREAKING ──────────────────────────────────────────

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes (ranges that still touch "now")
const HISTORICAL_CACHE_TTL = 24 * 60 * 60 * 1000; // 24h in-memory for immutable past ranges
const MAX_CACHE_SIZE = 200;

// A range whose end is older than ~2 days can never change (past daily candles
// are immutable) — so it can be cached aggressively by the browser/CDN. Ranges
// that touch the last couple of days still have a forming latest bar.
const RECENT_SECONDS = 2 * 24 * 3600;
const isHistoricalRange = (to: number): boolean =>
  to < Math.floor(Date.now() / 1000) - RECENT_SECONDS;

// Cache-Control for Vercel's edge CDN (s-maxage) + the browser (max-age).
// The datafeed snaps request windows to 60s buckets so concurrent viewers share
// a URL. s-maxage must reach at least that far or the shared entry expires before
// the URL rotates and the sharing buys nothing; stale-while-revalidate then lets
// the edge answer instantly while it refreshes behind the request. Staleness on
// the forming bar is invisible — the realtime poll refreshes it on its own cycle.
const cacheControlFor = (to: number): string =>
  isHistoricalRange(to)
    ? 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
    : 'public, max-age=15, s-maxage=60, stale-while-revalidate=300';

interface CacheEntry {
  data: HistoryResponse;
  timestamp: number;
  hits: number;
}

const historyCache = new Map<string, CacheEntry>();

/**
 * The symbols the warm store holds, as a set built once.
 *
 * Checked before touching the network so the uncurated long tail — which the
 * app still serves, it just does not pre-render or pre-warm it — costs a set
 * lookup rather than a query that was always going to miss.
 */
const WARM_SYMBOLS = new Set<string>(SYMBOL_UNIVERSE);

/**
 * Whether the warm store could plausibly answer this request at all.
 *
 * Daily only, and only for a bare curated ticker. An exchange-prefixed symbol
 * (`NASDAQ:AAPL`, `BINANCE:BTCUSDT`) is normalised further down and is not what
 * the refresh job stores, so it is left to the providers.
 */
function isWarmCandidate(symbol: string, resolution: string): boolean {
  const upper = resolution.toUpperCase();
  if (upper !== 'D' && upper !== '1D') return false;
  if (symbol.includes(':')) return false;
  return WARM_SYMBOLS.has(symbol);
}

function getCacheKey(symbol: string, res: string, from: number, to: number): string {
  return `${symbol}:${res}:${from}:${to}`;
}

function pruneCache(): void {
  if (historyCache.size > MAX_CACHE_SIZE) {
    const entries = Array.from(historyCache.entries())
      .sort((a, b) => a[1].hits - b[1].hits);

    const toRemove = entries.slice(0, Math.floor(MAX_CACHE_SIZE * 0.2));
    toRemove.forEach(([key]) => historyCache.delete(key));

    console.log(`[History] 🗑️ Cache pruned, removed ${toRemove.length} entries`);
  }
}

// ── RESPONSE TYPES ──────────────────────────────────────────────────────

interface HistoryResponse {
  s: 'ok' | 'no_data' | 'error';
  t?: number[];
  o?: number[];
  h?: number[];
  l?: number[];
  c?: number[];
  v?: number[];
  nextTime?: number;
  /** Lower coverage boundary in seconds when an exchange returns a bounded page. */
  coveredFrom?: number;
  errmsg?: string;
}

// ── VALIDATION & NORMALIZATION ──────────────────────────────────────────

/**
 * How far back to look for the nearest earlier bar when a requested window came
 * back empty. Wide enough to clear the longest realistic gap for the resolution
 * — a market closure, a delisting pause, or just a sparse intraday stretch —
 * without asking a provider for decades of data on every weekend-shaped request.
 */
function probeSpanSeconds(resolution: string): number {
  const DAY = 24 * 3600;
  const upper = resolution.toUpperCase();
  if (upper === 'M' || upper === '1M') return 3650 * DAY;   // 10y
  if (upper === 'W' || upper === '1W') return 730 * DAY;    // 2y
  if (upper === 'D' || upper === '1D') return 400 * DAY;    // >1y, clears any closure
  const minutes = parseInt(resolution, 10);
  if (!Number.isFinite(minutes) || minutes <= 0) return 30 * DAY;
  // Intraday history is short-lived upstream, so a long probe would be wasted.
  return Math.min(Math.max(minutes * 60 * 500, 7 * DAY), 60 * DAY);
}

/**
 * Separates provider latency from our own overhead, which is the distinction the
 * whole caching strategy rests on — a slow response caused by Yahoo and one
 * caused by a cache miss need completely different fixes. DevTools renders this
 * in Network → Timing with no extra tooling; the client reads it in
 * lib/chart-metrics.ts.
 */
function serverTiming(upstreamMs: number, cache: 'HIT' | 'MISS', bars: number): string {
  return `upstream;dur=${Math.round(upstreamMs)}, cache;desc="${cache}", bars;desc="${bars}"`;
}

function barsToUDF(bars: BarData[]): HistoryResponse {
  if (bars.length === 0) return { s: 'no_data' };

  const t = bars.map((b) => b.time);
  const o = bars.map((b) => b.open);
  const h = bars.map((b) => b.high);
  const l = bars.map((b) => b.low);
  const c = bars.map((b) => b.close);
  const v = bars.map((b) => b.volume);

  return { s: 'ok', t, o, h, l, c, v };
}

// ── PROVIDER IMPLEMENTATIONS ────────────────────────────────────────────

/**
 * Binance hosts to try, in order.
 *
 * `api.binance.com` refuses requests from some jurisdictions — including US
 * datacenters, which is exactly where this runs on Vercel — with 451 or 403.
 * `data-api.binance.vision` is Binance's public market-data mirror: same paths,
 * same response shape, no key required, and not subject to that restriction.
 *
 * This is worth a fallback rather than a shrug because of what failure costs
 * downstream. When Binance was refused, the waterfall fell through to Yahoo,
 * whose crypto bars are a *different instrument* (BTC-USD, not BTCUSDT — ~$91
 * apart when measured) and whose forming bar is stamped with the wall clock
 * rather than the period open. The chart then drew Yahoo history against
 * Binance live ticks, jumping on every tick and snapping back on every poll.
 *
 * It also went unnoticed for a long time because a developer machine on a
 * non-US connection reaches the primary host perfectly well: the bug only ever
 * appeared in production.
 */
const BINANCE_HOSTS = ['https://api.binance.com', 'https://data-api.binance.vision'];

/**
 * The host that last worked, remembered across requests on a warm instance so a
 * blocked primary is not re-attempted (and re-timed-out) on every single call.
 * Only ever a cache — a cold start simply re-discovers it.
 */
let preferredBinanceHost: string | null = null;

/** Statuses worth trying another host for, as opposed to our own bad request. */
function isHostRefusal(status: number): boolean {
  // 451 unavailable for legal reasons and 403 are the geo-block; 429 and 5xx
  // are that host being unhappy rather than the request being wrong. A 400 is
  // ours and would fail identically everywhere, so it is not retried.
  return status === 451 || status === 403 || status === 429 || status >= 500;
}

/**
 * Fetches one klines page, failing over between hosts.
 *
 * The chosen host is pinned for the rest of the paging loop (and for later
 * requests on this instance) so a multi-page fetch cannot end up interleaving
 * two sources.
 */
async function fetchBinanceKlines(path: string, headers: Record<string, string>): Promise<Response> {
  const hosts = preferredBinanceHost
    ? [preferredBinanceHost, ...BINANCE_HOSTS.filter((h) => h !== preferredBinanceHost)]
    : BINANCE_HOSTS;

  let lastError: unknown = new Error('no Binance host attempted');

  for (const host of hosts) {
    try {
      const res = await fetch(`${host}${path}`, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) {
        if (isHostRefusal(res.status)) {
          console.log(`[History] ↩️ Binance host ${host} refused (${res.status}), trying next`);
          lastError = new Error(`HTTP ${res.status}`);
          if (preferredBinanceHost === host) preferredBinanceHost = null;
          continue;
        }
        throw new Error(`HTTP ${res.status}`);
      }

      if (preferredBinanceHost !== host) {
        console.log(`[History] 📍 Binance host: ${host}`);
        preferredBinanceHost = host;
      }
      return res;
    } catch (e) {
      // A timeout or a transport error is also worth the next host.
      lastError = e;
      if (preferredBinanceHost === host) preferredBinanceHost = null;
    }
  }

  throw lastError;
}

async function fetchFromBinance(
  ticker: string,
  mapped: ResolutionMaps,
  from: number,
  to: number,
  apiKey: string | undefined
): Promise<BarData[]> {
  if (isCircuitOpen('binance')) {
    console.log('[History] ⏭️ Binance circuit OPEN, skipping');
    return [];
  }

  try {
    console.log(`[History] 🔗 Waterfall #1: Trying Binance for ${ticker} (${mapped.binance})`);

    const headers: Record<string, string> = {};
    if (apiKey) headers['X-MBX-APIKEY'] = apiKey;

    let fetchStart = from * 1000;
    const endMs = to * 1000;
    const raw: any[] = [];

    while (fetchStart <= endMs && raw.length < 20000) {
      const path = `/api/v3/klines?symbol=${encodeURIComponent(ticker)}&interval=${mapped.binance}&startTime=${fetchStart}&endTime=${endMs}&limit=1000`;

      const res = await fetchBinanceKlines(path, headers);

      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) break;

      raw.push(...data);

      if (data.length < 1000) break;
      fetchStart = data[data.length - 1][0] + 1;
    }

    // Reaching here means the request(s) succeeded; empty is not a failure.
    recordProviderSuccess('binance');
    if (raw.length === 0) {
      console.log('[History] ⚪ Binance: no data for this range');
      return [];
    }

    const bars: BarData[] = raw.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: parseFloat(k[1]),
      high: parseFloat(k[2]),
      low: parseFloat(k[3]),
      close: parseFloat(k[4]),
      volume: parseFloat(k[5]),
    }));

    // If the caller requested a range reaching up to recent times (within 3 days of now),
    // but Binance's latest bar is older than 5 days, Binance has halted/delisted this pair.
    // Return empty so the waterfall falls through to active venues (e.g. OKX).
    const latestBarTime = bars[bars.length - 1]?.time ?? 0;
    const nowSec = Math.floor(Date.now() / 1000);
    if (to > nowSec - 86400 * 3 && latestBarTime < nowSec - 86400 * 5) {
      console.log(`[History] ⚠️ Binance market appears halted/delisted (last bar ${new Date(latestBarTime * 1000).toISOString()}), falling through`);
      return [];
    }

    console.log(`[History] ✅ Binance: ${bars.length} bars`);
    return normalizeBars(bars);
  } catch (e) {
    recordProviderFailure('binance');
    console.error(`[History] ❌ Binance failed: ${e}`);
    return [];
  }
}

function mapToOkxBar(binanceInterval: string): string {
  if (binanceInterval === '1d') return '1D';
  if (binanceInterval === '1w') return '1W';
  if (binanceInterval === '1M') return '1M';
  if (binanceInterval.endsWith('h')) return binanceInterval.toUpperCase();
  return binanceInterval;
}

async function fetchFromOkx(
  rawTicker: string,
  mapped: ResolutionMaps,
  from: number,
  to: number
): Promise<BarData[]> {
  try {
    let instId = rawTicker;
    if (instId === 'USDC') {
      instId = 'USDC-USDT';
    } else if (instId === 'USDT') {
      instId = 'USDC-USDT';
    } else if (!instId.includes('-')) {
      if (instId.length > 4 && instId.endsWith('USDT')) instId = `${instId.slice(0, -4)}-USDT`;
      else if (instId.length > 4 && instId.endsWith('USDC')) instId = `${instId.slice(0, -4)}-USDC`;
      else if (instId.length > 3 && instId.endsWith('USD')) instId = `${instId.slice(0, -3)}-USDT`;
      else instId = `${instId}-USDT`;
    } else if (instId.endsWith('-USD')) {
      instId = `${instId.slice(0, -4)}-USDT`;
    }
    const bar = mapToOkxBar(mapped.binance);
    const after = to * 1000;
    // OKX's `after` cursor means older than this timestamp. Keep the lower
    // boundary local so each page advances backwards from the actual oldest bar.
    // The client tracks returned coverage and requests further pages as needed.
    let url = `https://www.okx.com/api/v5/market/candles?instId=${encodeURIComponent(instId)}&bar=${bar}&after=${after}&limit=300`;
    let res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    let json = res.ok ? await res.json() : null;

    // 2) If empty, fall back to deep history endpoint
    if (!json?.data || !Array.isArray(json.data) || json.data.length === 0) {
      url = `https://www.okx.com/api/v5/market/history-candles?instId=${encodeURIComponent(instId)}&bar=${bar}&after=${after}&limit=300`;
      res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      json = res.ok ? await res.json() : null;
    }

    if (!json?.data || !Array.isArray(json.data) || json.data.length === 0) return [];

    const bars: BarData[] = json.data.map((k: string[]) => ({
      time: Math.floor(parseInt(k[0], 10) / 1000),
      open: parseFloat(k[1]),
      high: parseFloat(k[2]),
      low: parseFloat(k[3]),
      close: parseFloat(k[4]),
      volume: parseFloat(k[5]),
    }));

    const normalized = normalizeBars(bars).filter((candle) => candle.time >= from && candle.time <= to);
    const latestBarTime = normalized[normalized.length - 1]?.time ?? 0;
    const nowSec = Math.floor(Date.now() / 1000);
    if (to > nowSec - 86400 * 3 && latestBarTime < nowSec - 86400 * 5) {
      console.log(`[History] ⚠️ OKX market appears halted/delisted (last bar ${new Date(latestBarTime * 1000).toISOString()}), falling through`);
      return [];
    }

    return normalized;
  } catch (e) {
    console.error(`[History] ❌ OKX failed: ${e}`);
    return [];
  }
}

function mapToCoinbaseGranularity(resolution: string): number {
  const n = parseInt(resolution, 10);
  if (!isNaN(n) && n > 0) {
    if (n < 5) return 60; // 1m
    if (n < 15) return 300; // 5m
    if (n < 60) return 900; // 15m
    if (n < 360) return 3600; // 1h
    return 21600; // 6h
  }
  return 86400; // 1d
}

async function fetchFromCoinbase(
  rawTicker: string,
  resolution: string,
  from: number,
  to: number
): Promise<BarData[]> {
  try {
    let productId = rawTicker;
    if (productId === 'USDC') {
      productId = 'USDC-USD';
    } else if (productId === 'USDT') {
      productId = 'USDT-USD';
    } else if (!productId.includes('-')) {
      if (productId.length > 3 && productId.endsWith('USD')) productId = `${productId.slice(0, -3)}-USD`;
      else if (productId.length > 4 && productId.endsWith('USDC')) productId = `${productId.slice(0, -4)}-USDC`;
      else if (productId.length > 4 && productId.endsWith('USDT')) productId = `${productId.slice(0, -4)}-USDT`;
    }
    const granularity = mapToCoinbaseGranularity(resolution);
    const startIso = new Date(from * 1000).toISOString();
    const endIso = new Date(to * 1000).toISOString();
    const url = `https://api.exchange.coinbase.com/products/${encodeURIComponent(productId)}/candles?granularity=${granularity}&start=${startIso}&end=${endIso}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    if (!Array.isArray(json) || json.length === 0) return [];

    // Coinbase candle format: [time, low, high, open, close, volume]
    const bars: BarData[] = json.map((k: number[]) => ({
      time: k[0],
      open: k[3],
      high: k[2],
      low: k[1],
      close: k[4],
      volume: k[5] || 0,
    }));

    const normalized = normalizeBars(bars);
    const latestBarTime = normalized[normalized.length - 1]?.time ?? 0;
    const nowSec = Math.floor(Date.now() / 1000);
    if (to > nowSec - 86400 * 3 && latestBarTime < nowSec - 86400 * 5) {
      console.log(`[History] ⚠️ Coinbase market appears halted/delisted (last bar ${new Date(latestBarTime * 1000).toISOString()}), falling through`);
      return [];
    }

    return normalized;
  } catch (e) {
    console.error(`[History] ❌ Coinbase failed: ${e}`);
    return [];
  }
}

function mapToBitgetGranularity(binanceInterval: string): string {
  if (binanceInterval === '1m') return '1min';
  if (binanceInterval === '5m') return '5min';
  if (binanceInterval === '15m') return '15min';
  if (binanceInterval === '30m') return '30min';
  if (binanceInterval === '1h') return '1h';
  if (binanceInterval === '4h') return '4h';
  if (binanceInterval === '6h') return '6h';
  if (binanceInterval === '12h') return '12h';
  if (binanceInterval === '1d') return '1day';
  if (binanceInterval === '1w') return '1week';
  if (binanceInterval === '1M') return '1M';
  return '1day';
}

async function fetchFromBitget(
  ticker: string,
  mapped: ResolutionMaps,
  from: number,
  to: number
): Promise<BarData[]> {
  try {
    let sym = ticker;
    if (sym.includes('-')) sym = sym.replace('-', '');
    if (sym.length > 3 && sym.endsWith('USD') && !sym.endsWith('USDT') && !sym.endsWith('USDC')) {
      sym = `${sym.slice(0, -3)}USDT`;
    }
    const gran = mapToBitgetGranularity(mapped.binance);
    const startMs = from * 1000;
    const endMs = to * 1000;
    const url = `https://api.bitget.com/api/v2/spot/market/candles?symbol=${encodeURIComponent(sym)}&granularity=${gran}&startTime=${startMs}&endTime=${endMs}&limit=1000`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'WOWS/1.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    if (!Array.isArray(json?.data) || json.data.length === 0) return [];

    // Bitget candle format: [ts, open, high, low, close, baseVolume, quoteVolume, usdtVolume]
    const bars: BarData[] = json.data.map((k: string[]) => ({
      time: Math.floor(parseInt(k[0], 10) / 1000),
      open: parseFloat(k[1]),
      high: parseFloat(k[2]),
      low: parseFloat(k[3]),
      close: parseFloat(k[4]),
      volume: parseFloat(k[5]),
    }));

    const normalized = normalizeBars(bars);
    const latestBarTime = normalized[normalized.length - 1]?.time ?? 0;
    const nowSec = Math.floor(Date.now() / 1000);
    if (to > nowSec - 86400 * 3 && latestBarTime < nowSec - 86400 * 5) {
      console.log(`[History] ⚠️ Bitget market appears halted/delisted (last bar ${new Date(latestBarTime * 1000).toISOString()}), falling through`);
      return [];
    }

    return normalized;
  } catch (e) {
    console.error(`[History] ❌ Bitget failed: ${e}`);
    return [];
  }
}

/**
 * Fetches a 1m window that exceeds Yahoo's 8-day-per-request cap.
 *
 * Without this a wider window came back completely empty and a 1m chart could
 * not scroll past ~8 days at all — so this is a capability fix as much as a
 * speed one. Parallel here beats sequential (1,925ms against 3,637ms for 30
 * days), which is the opposite of every other resolution: see lib/history-chunks.ts.
 */
async function fetchFromYahooChunked(
  yahooTicker: string,
  mapped: ResolutionMaps,
  from: number,
  to: number
): Promise<BarData[]> {
  const spans = chunkSpans(from, to);
  if (spans.length <= 1) return fetchFromYahoo(yahooTicker, mapped, from, to);

  console.log(`[History] 1m window spans ${spans.length} chunks; <=${MAX_PARALLEL_CHUNKS} at a time`);

  const collected: BarData[] = [];
  for (let i = 0; i < spans.length; i += MAX_PARALLEL_CHUNKS) {
    const batch = spans.slice(i, i + MAX_PARALLEL_CHUNKS);
    const results = await Promise.all(
      batch.map(([f, t]) => fetchFromYahoo(yahooTicker, mapped, f, t))
    );
    let empties = 0;
    for (const bars of results) {
      if (bars.length === 0) empties++;
      collected.push(...bars);
    }
    // Spans run newest-first, so a wholly empty batch means we have reached the
    // provider's retention limit and everything older is empty too.
    if (empties === batch.length) break;
  }

  // normalizeBars sorts and dedupes, so the shared chunk boundaries are safe.
  return normalizeBars(collected);
}

async function fetchFromPolygon(
  ticker: string,
  mapped: ResolutionMaps,
  from: number,
  to: number,
  apiKey: string
): Promise<BarData[]> {
  if (isCircuitOpen('polygon')) {
    console.log('[History] ⏭️ Polygon circuit OPEN, skipping');
    return [];
  }

  try {
    console.log(`[History] 🔗 Waterfall #2: Trying Polygon for ${ticker}`);

    const fromDate = new Date(from * 1000).toISOString().slice(0, 10);
    const toDate = new Date(to * 1000).toISOString().slice(0, 10);
    const url = `https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(ticker)}/range/${mapped.polyMult}/${mapped.poly}/${fromDate}/${toDate}?adjusted=true&sort=asc&limit=50000&apiKey=${apiKey}`;

    const res = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    // 200 OK → provider healthy; an empty result set is not a failure.
    recordProviderSuccess('polygon');
    if (!data.results?.length) {
      console.log('[History] ⚪ Polygon: no results for this range');
      return [];
    }

    const bars: BarData[] = data.results.map((r: any) => ({
      time: Math.floor(r.t / 1000),
      open: r.o,
      high: r.h,
      low: r.l,
      close: r.c,
      volume: r.v || 0,
    }));

    console.log(`[History] ✅ Polygon: ${bars.length} bars`);
    return normalizeBars(bars);
  } catch (e) {
    recordProviderFailure('polygon');
    console.error(`[History] ❌ Polygon failed: ${e}`);
    return [];
  }
}


// ── MAIN HANDLER ────────────────────────────────────────────────────────

export async function GET(request: Request): Promise<NextResponse<HistoryResponse>> {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get('symbol')?.toUpperCase() || '';
  const window = parseHistoryWindow({
    resolution: searchParams.get('resolution'),
    from: searchParams.get('from'),
    to: searchParams.get('to'),
  });

  if (!symbol || 'error' in window) {
    return NextResponse.json({ s: 'error', errmsg: 'Invalid parameters' }, { status: 400 });
  }

  const { resolution, from, to } = window.value;

  // Check cache
  const cacheKey = getCacheKey(symbol, resolution, from, to);
  const cached = historyCache.get(cacheKey);

  const memTtl = isHistoricalRange(to) ? HISTORICAL_CACHE_TTL : CACHE_TTL;
  if (cached && Date.now() - cached.timestamp < memTtl) {
    cached.hits++;
    console.log(`[History] 💾 Cache HIT for ${cacheKey} (${cached.hits} hits)`);
    return NextResponse.json(cached.data, {
      headers: {
        'X-Cache': 'HIT',
        'X-Cache-Hits': cached.hits.toString(),
        'Cache-Control': cacheControlFor(to),
        // No upstream call at all on a hit — that zero is the point of the metric.
        'Server-Timing': serverTiming(0, 'HIT', cached.data.t?.length ?? 0),
      },
    });
  }

  // The warm store: daily bars for the curated symbols, refilled nightly by
  // `warmDailyBars`. Sits between the in-memory cache and the providers because
  // it answers the case that actually hurts — a cold process serving a chart's
  // opening two years, which otherwise costs a ~2s Yahoo round trip per pane.
  //
  // Every gate below is cheaper than the one after it, so a symbol this cache
  // does not cover costs a string comparison and a set lookup, not a query. A
  // miss, a malformed row, a store that is down, or bars too stale to trust all
  // fall through to the providers untouched: this can make a request fast, and
  // must never be the reason one fails.
  if (isWarmCandidate(symbol, resolution)) {
    const warm = await readSeries(symbol, WARM_RESOLUTION);

    if (warm && isWarmUsable(warm, Date.now())) {
      const slice = sliceWindow(warm.payload, from, to);

      if (slice.s === 'ok') {
        // Fill the in-memory cache too, so an identical request on this
        // instance skips the store entirely and reuses the existing pruning.
        historyCache.set(cacheKey, { data: slice, timestamp: Date.now(), hits: 0 });
        pruneCache();

        console.log(`[History] 🔥 Warm HIT for ${symbol} (${slice.t?.length ?? 0} bars)`);
        return NextResponse.json(slice, {
          headers: {
            'X-Cache': 'WARM',
            'Cache-Control': cacheControlFor(to),
            // Zero upstream, like a memory hit — the whole point of the store.
            'Server-Timing': serverTiming(0, 'HIT', slice.t?.length ?? 0),
          },
        });
      }
    }
  }

  console.log(`[History] 🔍 Cache MISS for ${cacheKey}, fetching from providers...`);

  // Normalize symbol - handle exchange prefixes and detect crypto
  let ticker = symbol;
  let isCrypto = false;
  let exchangePrefix = '';

  if (symbol.includes(':')) {
    [exchangePrefix, ticker] = symbol.split(':');
    const upperPrefix = exchangePrefix.toUpperCase();
    isCrypto = upperPrefix === 'BINANCE' || upperPrefix === 'OKX' || upperPrefix === 'COINBASE' || upperPrefix === 'INDEX' || upperPrefix === 'BYBIT' || upperPrefix === 'BITGET' || upperPrefix === 'HTX';
  }

  // If no prefix, check if ticker looks like crypto (USDT, BTC, ETH suffixes or catalog match)
  if (!isCrypto) {
    const cryptoInfo = detectCryptoVenueAndSymbol(symbol);
    if (
      cryptoInfo.isCrypto ||
      ticker === 'USDC' ||
      ticker === 'USDT' ||
      (ticker.length > 4 && (ticker.endsWith('USDT') || ticker.endsWith('USDC'))) ||
      ticker.endsWith('BTC') ||
      ticker.endsWith('ETH')
    ) {
      isCrypto = true;
    }
  }

  // Clean up ticker format (remove /, -)
  ticker = ticker.replace(/[\/-]/g, '').toUpperCase();
  const selectedVenue = exchangePrefix.toLowerCase();
  const explicitVenue = isCryptoVenue(selectedVenue) ? selectedVenue : undefined;

  // If identified as crypto:
  // Normalize stablecoins and bare tickers (e.g. USDC -> USDCUSDT, BTC -> BTCUSDT)
  if (explicitVenue) {
    ticker = resolveMarketSymbol(explicitVenue, ticker).replace('/', '');
  } else if (isCrypto) {
    if (ticker === 'USDC' || ticker === 'USDT') {
      ticker = 'USDCUSDT';
    } else if (
      !ticker.endsWith('USDT') &&
      !(ticker.length > 4 && ticker.endsWith('USDC')) &&
      !(ticker.length > 3 && ticker.endsWith('USD'))
    ) {
      ticker = `${ticker}USDT`;
    }
  }

  const mapped = mapResolution(resolution);
  const POLYGON = process.env.POLYGON_API_KEY;
  const BINANCE = process.env.BINANCE_API_KEY;

  // Spans the whole waterfall including the no_data probe below, so the number
  // reported is the real cost of a miss rather than of one lucky provider.
  const upstreamStart = Date.now();
  let bars: BarData[] = [];
  const fetchSelectedVenue = async (start: number, end: number) => {
    if (explicitVenue === 'okx') return fetchFromOkx(ticker, mapped, start, end);
    if (explicitVenue === 'binance') return fetchFromBinance(ticker, mapped, start, end, BINANCE);
    if (explicitVenue === 'bitget') return fetchFromBitget(ticker, mapped, start, end);
    return fetchVenueHistory(explicitVenue!, ticker, mapped.binance, start, end);
  };

  // Crypto → Binance/OKX (with Yahoo -USD fallback). Stocks → Yahoo first, then
  // Polygon only if Yahoo came back empty — it is rate-limited on the free tier,
  // so we avoid hammering it on every request.
  const yahooTicker = ticker === 'USDCUSDT' || ticker === 'USDC'
    ? 'USDC-USD'
    : ticker === 'USDT' || ticker === 'USDTUSD'
      ? 'USDT-USD'
      : (ticker.length > 4 && ticker.endsWith('USDT'))
        ? `${ticker.slice(0, -4)}-USD`
        : ticker;

  if (explicitVenue) {
    try { bars = await fetchSelectedVenue(from, to); }
    catch (error) {
      console.warn(`[History] ${explicitVenue} candles unavailable:`, error);
      return NextResponse.json({ s: 'error', errmsg: `${explicitVenue.toUpperCase()} history unavailable` }, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }
  } else if (isCrypto) {
    const venue = exchangePrefix.toUpperCase();
    if (venue === 'BITGET') {
      bars = await fetchFromBitget(ticker, mapped, from, to);
      if (bars.length === 0) bars = await fetchFromOkx(ticker, mapped, from, to);
      if (bars.length === 0) bars = await fetchFromBinance(ticker, mapped, from, to, BINANCE);
      if (bars.length === 0) bars = await fetchFromCoinbase(ticker, resolution, from, to);
    } else if (venue === 'OKX') {
      bars = await fetchFromOkx(ticker, mapped, from, to);
      if (bars.length === 0) bars = await fetchFromBitget(ticker, mapped, from, to);
      if (bars.length === 0) bars = await fetchFromBinance(ticker, mapped, from, to, BINANCE);
      if (bars.length === 0) bars = await fetchFromCoinbase(ticker, resolution, from, to);
    } else if (venue === 'COINBASE') {
      bars = await fetchFromCoinbase(ticker, resolution, from, to);
      if (bars.length === 0) bars = await fetchFromBinance(ticker, mapped, from, to, BINANCE);
      if (bars.length === 0) bars = await fetchFromOkx(ticker, mapped, from, to);
      if (bars.length === 0) bars = await fetchFromBitget(ticker, mapped, from, to);
    } else {
      bars = await fetchFromBinance(ticker, mapped, from, to, BINANCE);
      if (bars.length === 0) bars = await fetchFromOkx(ticker, mapped, from, to);
      if (bars.length === 0) bars = await fetchFromBitget(ticker, mapped, from, to);
      if (bars.length === 0) bars = await fetchFromCoinbase(ticker, resolution, from, to);
    }
    if (bars.length === 0) {
      bars = await fetchFromYahoo(yahooTicker, mapped, from, to);
    }
  } else {
    // 1) Yahoo first — the reliable free source. 1m needs splitting because the
    //    provider caps that resolution at 8 days per request.
    bars = isOneMinute(resolution)
      ? await fetchFromYahooChunked(yahooTicker, mapped, from, to)
      : await fetchFromYahoo(yahooTicker, mapped, from, to);

    // 2) Fall back to Polygon only if Yahoo had nothing. The Finnhub tier that
    //    used to sit here is gone: /stock/candle is a paid endpoint now, so on
    //    the free tier it could only ever add a wasted round trip to an already
    //    slow path. Finnhub is still used for search, symbols, logos and news.
    if (bars.length === 0 && POLYGON) {
      bars = await fetchFromPolygon(ticker, mapped, from, to, POLYGON);
    }
  }

  // Build response
  const response = barsToUDF(bars);
  if (isCrypto && bars.length > 0) {
    response.coveredFrom = Math.max(from, bars[0].time);
  }

  // An empty window is ambiguous: it can mean "this range happens to hold no
  // trading days" (a weekend, a holiday stretch) or "this symbol has no older
  // history". UDF distinguishes them with `nextTime`, and the difference matters
  // — `no_data` WITHOUT `nextTime` tells the library there is nothing older at
  // all, so it stops paging permanently and the user can no longer scroll back.
  //
  // Probe further back for the most recent bar before this window. If one
  // exists, point the library at it instead of ending history there.
  if (response.s === 'no_data') {
    const probeFrom = from - probeSpanSeconds(resolution);
    const probeKey = `${symbol}:${resolution}:probe:${probeFrom}:${from}`;
    const cachedProbe = historyCache.get(probeKey);

    let nextTime: number | undefined;
    if (cachedProbe && Date.now() - cachedProbe.timestamp < HISTORICAL_CACHE_TTL) {
      nextTime = cachedProbe.data.nextTime;
    } else {
      let older: BarData[] = [];
      if (explicitVenue) {
        try { older = await fetchSelectedVenue(probeFrom, from); } catch { /* retry on a later request */ }
      } else if (isCrypto) {
        const venue = exchangePrefix.toUpperCase();
        if (venue === 'BITGET') {
          older = await fetchFromBitget(ticker, mapped, probeFrom, from);
          if (older.length === 0) older = await fetchFromOkx(ticker, mapped, probeFrom, from);
          if (older.length === 0) older = await fetchFromBinance(ticker, mapped, probeFrom, from, BINANCE);
          if (older.length === 0) older = await fetchFromCoinbase(ticker, resolution, probeFrom, from);
        } else if (venue === 'OKX') {
          older = await fetchFromOkx(ticker, mapped, probeFrom, from);
          if (older.length === 0) older = await fetchFromBitget(ticker, mapped, probeFrom, from);
          if (older.length === 0) older = await fetchFromBinance(ticker, mapped, probeFrom, from, BINANCE);
          if (older.length === 0) older = await fetchFromCoinbase(ticker, resolution, probeFrom, from);
        } else if (venue === 'COINBASE') {
          older = await fetchFromCoinbase(ticker, resolution, probeFrom, from);
          if (older.length === 0) older = await fetchFromBinance(ticker, mapped, probeFrom, from, BINANCE);
          if (older.length === 0) older = await fetchFromOkx(ticker, mapped, probeFrom, from);
          if (older.length === 0) older = await fetchFromBitget(ticker, mapped, probeFrom, from);
        } else {
          older = await fetchFromBinance(ticker, mapped, probeFrom, from, BINANCE);
          if (older.length === 0) older = await fetchFromOkx(ticker, mapped, probeFrom, from);
          if (older.length === 0) older = await fetchFromBitget(ticker, mapped, probeFrom, from);
          if (older.length === 0) older = await fetchFromCoinbase(ticker, resolution, probeFrom, from);
        }
      } else {
        older = await fetchFromYahoo(yahooTicker, mapped, probeFrom, from);
      }
      nextTime = older.length > 0 ? older[older.length - 1].time : undefined;
      historyCache.set(probeKey, {
        data: { s: 'no_data', nextTime }, timestamp: Date.now(), hits: 0,
      });
      pruneCache();
    }

    if (nextTime !== undefined) {
      response.nextTime = nextTime;
      console.log(`[History] gap in requested range; nextTime=${nextTime}`);
    }
  }

  // Cache result
  if (response.s === 'ok' && response.t) {
    historyCache.set(cacheKey, { data: response, timestamp: Date.now(), hits: 0 });
    pruneCache();
    console.log(`[History] 💾 Cached ${response.t.length} bars`);
  }

  return NextResponse.json(response, {
    headers: {
      'X-Cache': 'MISS',
      'X-Provider-Status': explicitVenue ?? (isCrypto ? 'Multi-provider' : 'Yahoo'),
      // Only cache successful candle data; let no-data/errors be retried.
      'Cache-Control': response.s === 'ok' ? cacheControlFor(to) : 'no-store',
      'Server-Timing': serverTiming(Date.now() - upstreamStart, 'MISS', response.t?.length ?? 0),
    },
  });
}
