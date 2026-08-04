/* eslint-disable @typescript-eslint/no-explicit-any -- normalizes untyped JSON from external market-data APIs */
import { NextResponse } from 'next/server';
import { chunkSpans, isOneMinute, MAX_PARALLEL_CHUNKS } from '@/lib/history-chunks';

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
const CIRCUIT_BREAKER_THRESHOLD = 3;
const CIRCUIT_BREAKER_TIMEOUT = 60 * 1000; // 1 minute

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

interface CircuitBreakerState {
  failures: number;
  lastFailure: number;
  isOpen: boolean;
}

const historyCache = new Map<string, CacheEntry>();
const circuitBreakers = new Map<string, CircuitBreakerState>();

function getCacheKey(symbol: string, res: string, from: number, to: number): string {
  return `${symbol}:${res}:${from}:${to}`;
}

function initCircuitBreaker(provider: string): void {
  if (!circuitBreakers.has(provider)) {
    circuitBreakers.set(provider, {
      failures: 0,
      lastFailure: 0,
      isOpen: false,
    });
  }
}

function recordProviderFailure(provider: string): void {
  initCircuitBreaker(provider);
  const state = circuitBreakers.get(provider)!;
  state.failures++;
  state.lastFailure = Date.now();

  if (state.failures >= CIRCUIT_BREAKER_THRESHOLD) {
    state.isOpen = true;
    console.warn(`[History] ⚠️ Circuit breaker OPEN for ${provider}`);
  }
}

function recordProviderSuccess(provider: string): void {
  const state = circuitBreakers.get(provider);
  if (state) {
    state.failures = 0;
    state.isOpen = false;
  }
}

function isCircuitOpen(provider: string): boolean {
  const state = circuitBreakers.get(provider);
  if (!state || !state.isOpen) return false;

  if (Date.now() - state.lastFailure > CIRCUIT_BREAKER_TIMEOUT) {
    state.failures = 0;
    state.isOpen = false;
    console.log(`[History] 🔄 Circuit breaker RESET for ${provider}`);
    return false;
  }

  return true;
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

// ── RESOLUTION MAPPING ──────────────────────────────────────────────────

interface ResolutionMaps {
  poly: string;
  polyMult: number;
  binance: string;
  yahoo: string;
}

function mapResolution(res: string): ResolutionMaps {
  const upper = res.toUpperCase();

  if (upper === '1D' || upper === 'D') return { poly: 'day', polyMult: 1, binance: '1d', yahoo: '1d' };
  if (upper === '1W' || upper === 'W') return { poly: 'week', polyMult: 1, binance: '1w', yahoo: '1wk' };
  if (upper === '1M' || upper === 'M') return { poly: 'month', polyMult: 1, binance: '1M', yahoo: '1mo' };

  const n = parseInt(res, 10);
  if (!isNaN(n) && n > 0) {
    if (n >= 60) {
      const hours = n / 60;
      return { poly: 'hour', polyMult: hours, binance: `${hours}h`, yahoo: '60m' };
    }
    return { poly: 'minute', polyMult: n, binance: `${n}m`, yahoo: `${n}m` };
  }

  return { poly: 'day', polyMult: 1, binance: '1d', yahoo: '1d' };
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
  errmsg?: string;
}

interface BarData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// ── VALIDATION & NORMALIZATION ──────────────────────────────────────────

function validateBar(bar: BarData): boolean {
  return (
    bar.time > 0 &&
    bar.open > 0 &&
    bar.high >= bar.low &&
    bar.high >= bar.close &&
    bar.high >= bar.open &&
    bar.low <= bar.close &&
    bar.low <= bar.open &&
    bar.volume >= 0
  );
}

function normalizeBars(bars: BarData[]): BarData[] {
  return bars
    .filter(validateBar)
    .sort((a, b) => a.time - b.time)
    .reduce((unique, bar) => {
      if (unique.length === 0 || unique[unique.length - 1].time !== bar.time) {
        unique.push(bar);
      }
      return unique;
    }, [] as BarData[]);
}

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
      const res = await Promise.race([
        fetch(`${host}${path}`, { headers }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Binance timeout')), 10000)
        ),
      ]) as Response;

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

    console.log(`[History] ✅ Binance: ${bars.length} bars`);
    return normalizeBars(bars);
  } catch (e) {
    recordProviderFailure('binance');
    console.error(`[History] ❌ Binance failed: ${e}`);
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

    const res = await Promise.race([
      fetch(url),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Polygon timeout')), 10000)
      ),
    ]) as Response;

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


async function fetchFromYahoo(
  yahooTicker: string,
  mapped: ResolutionMaps,
  from: number,
  to: number
): Promise<BarData[]> {
  if (isCircuitOpen('yahoo')) {
    console.log('[History] ⏭️ Yahoo circuit OPEN, skipping');
    return [];
  }

  try {
    console.log(`[History] 🔗 Waterfall #4: Trying Yahoo for ${yahooTicker}`);

    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooTicker)}?interval=${mapped.yahoo}&period1=${from}&period2=${to}&includePrePost=false`;

    const res = await Promise.race([
      fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Yahoo timeout')), 10000)
      ),
    ]) as Response;

    // 400/404 mean "bad symbol or out-of-range request" for THIS query (e.g. a
    // recent listing asked for old dates) — Yahoo is still healthy, so treat it
    // as no-data and DON'T trip the global breaker. Only 429/5xx (and network/
    // timeout in catch) count as real provider-health failures.
    if (res.status === 400 || res.status === 404) {
      recordProviderSuccess('yahoo');
      console.log(`[History] ⚪ Yahoo: ${res.status} for ${yahooTicker} (bad symbol/range)`);
      return [];
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    const result = data?.chart?.result?.[0];

    // A 200 response proves Yahoo is healthy — reset its breaker even if this
    // particular range has no bars. Empty is NOT a provider failure.
    recordProviderSuccess('yahoo');

    if (!result?.timestamp?.length) {
      console.log('[History] ⚪ Yahoo: no data for this range');
      return [];
    }

    const timestamps: number[] = result.timestamp;
    const quote = result.indicators.quote[0];
    const bars: BarData[] = [];

    for (let i = 0; i < timestamps.length; i++) {
      const close = quote.close[i];
      if (close == null) continue;

      bars.push({
        time: timestamps[i],
        open: quote.open[i] ?? close,
        high: quote.high[i] ?? close,
        low: quote.low[i] ?? close,
        close,
        volume: quote.volume[i] ?? 0,
      });
    }

    if (bars.length === 0) {
      console.log('[History] ⚪ Yahoo: no valid bars for this range');
      return [];
    }

    console.log(`[History] ✅ Yahoo: ${bars.length} bars`);
    return normalizeBars(bars);
  } catch (e) {
    recordProviderFailure('yahoo');
    console.error(`[History] ❌ Yahoo failed: ${e}`);
    return [];
  }
}

// ── MAIN HANDLER ────────────────────────────────────────────────────────

export async function GET(request: Request): Promise<NextResponse<HistoryResponse>> {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get('symbol')?.toUpperCase() || '';
  const resolution = searchParams.get('resolution') || 'D';
  const from = parseInt(searchParams.get('from') || '0', 10);
  const to = parseInt(searchParams.get('to') || String(Math.floor(Date.now() / 1000)), 10);

  if (!symbol || from >= to) {
    return NextResponse.json({ s: 'error', errmsg: 'Invalid parameters' }, { status: 400 });
  }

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

  console.log(`[History] 🔍 Cache MISS for ${cacheKey}, fetching from providers...`);

  // Normalize symbol - handle exchange prefixes and detect crypto
  let ticker = symbol;
  let isCrypto = false;
  let exchangePrefix = '';

  if (symbol.includes(':')) {
    [exchangePrefix, ticker] = symbol.split(':');
    isCrypto = exchangePrefix === 'BINANCE' || exchangePrefix === 'INDEX';
  }

  // If no prefix, check if ticker looks like crypto (USDT, BTC, ETH suffixes)
  if (!isCrypto && (ticker.endsWith('USDT') || ticker.endsWith('BTC') || ticker.endsWith('ETH'))) {
    isCrypto = true;
  }

  // Clean up ticker format (remove /, -)
  ticker = ticker.replace(/[\/-]/g, '').toUpperCase();

  const mapped = mapResolution(resolution);
  const POLYGON = process.env.POLYGON_API_KEY;
  const BINANCE = process.env.BINANCE_API_KEY;

  // Spans the whole waterfall including the no_data probe below, so the number
  // reported is the real cost of a miss rather than of one lucky provider.
  const upstreamStart = Date.now();
  let bars: BarData[] = [];

  // Crypto → Binance (with Yahoo -USD fallback). Stocks → Yahoo first, then
  // Polygon only if Yahoo came back empty — it is rate-limited on the free tier,
  // so we avoid hammering it on every request.
  const yahooTicker = ticker.endsWith('USDT') ? `${ticker.slice(0, -4)}-USD` : ticker;

  if (isCrypto) {
    bars = await fetchFromBinance(ticker, mapped, from, to, BINANCE);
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
      const older = isCrypto
        ? await fetchFromBinance(ticker, mapped, probeFrom, from, BINANCE)
        : await fetchFromYahoo(yahooTicker, mapped, probeFrom, from);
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
      'X-Provider-Status': isCrypto ? 'Binance' : 'Multi-provider',
      // Only cache successful candle data; let no-data/errors be retried.
      'Cache-Control': response.s === 'ok' ? cacheControlFor(to) : 'no-store',
      'Server-Timing': serverTiming(Date.now() - upstreamStart, 'MISS', response.t?.length ?? 0),
    },
  });
}