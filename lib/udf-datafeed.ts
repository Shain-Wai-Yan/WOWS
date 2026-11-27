/* eslint-disable @typescript-eslint/no-explicit-any -- interfaces with untyped TradingView datafeed + external API JSON */

/**
 * A UDF datafeed for the TradingView Charting Library, talking to /api/tradingview.
 *
 * This is deliberately not the library's bundled `UDFCompatibleDatafeed` (vendored,
 * unused, at lib/datafeeds/). Two behaviours here have no equivalent there and exist
 * because the backend runs on free-tier APIs:
 *
 *   - polling pauses entirely while the tab is backgrounded, and
 *   - the poll interval is 60s rather than the library's 10s default.
 *
 * Everything else follows the library's own DataPulseProvider semantics — in
 * particular the new-bar transition in `handlePulse`, which the earlier version of
 * this file was missing. See lib/datafeeds/udf/src/data-pulse-provider.ts.
 */

import { chartMetrics, readCacheOutcome } from './chart-metrics.ts';
import { DATAFEED_CONFIG } from './datafeed-config.ts';
import { foldTick, rolledPastBar, alignTrailingBar, type LiveBar } from './live-bar.ts';
import { liveTicks, type LiveTick } from './live-ticks.ts';
import { alignDailyHistoryWindow, maxHistoryWindowSeconds } from './history-chunks.ts';
import { tradeStore } from './market-engine/trade-store.ts';
import { cryptoMarketAdapter } from './market-engine/ccxt-runtime.ts';
import type { Candle } from './market-engine/types.ts';
import { detectCryptoVenueAndSymbol } from './stream/symbols.ts';
import { chartInstrumentLogoUrl } from './symbol-logo.ts';
import { TtlCache } from './route-cache.ts';

/** How many (symbol, resolution) series to keep bars for. */
const MAX_HISTORY_CACHE_ENTRIES = 60;
/** Gentle on free APIs. The library's own default is 10s. */
const POLL_INTERVAL_MS = 60_000;
const HISTORY_TIMEOUT_MS = 20_000;
/** Floor between polls, so tab-flipping can't spam the upstream provider. */
const MIN_REFRESH_GAP_MS = 30_000;
/**
 * Floor between catch-up polls triggered by a bar rolling over.
 *
 * Short, because the whole point is not waiting out the 60s cycle, and the
 * cost is bounded anyway: a poll already in flight suppresses the next call,
 * and once the poll opens the new bar the ticks fold normally and stop asking.
 */
const ROLLOVER_POLL_GAP_MS = 5_000;
/** A cache reset refetches all history — rate-limit it hard. */
const RESET_COOLDOWN_MS = 5 * 60_000;

/**
 * How long a loaded series is reused for a fresh first-data request (a symbol
 * switch, a resolution change). Matched to the poll interval: within one tick
 * the newest bar cannot have changed in a way the realtime path won't deliver.
 */
const SERIES_TTL_MS = POLL_INTERVAL_MS;

/**
 * History request URLs are snapped to this many seconds so that everyone loading
 * the same symbol in the same minute produces a byte-identical URL, which a
 * shared cache can actually serve. Unsnapped, `to` is derived from the viewport
 * and is effectively unique per user, so the hit rate is ~0%.
 */
const CANONICAL_BUCKET_SECONDS = 60;

const DAY_SECONDS = 24 * 3600;
const YEAR_SECONDS = 365 * DAY_SECONDS;

const SERVER_TIME_TTL_MS = 30_000;
type ServerTimeSample = { seconds: number; receivedAt: number };
const serverTimeSamples = new TtlCache<ServerTimeSample>(8, SERVER_TIME_TTL_MS);
const pendingServerTimes = new Map<string, Promise<ServerTimeSample | undefined>>();
const pendingSymbolRequests = new Map<string, Promise<{ info: any; fallback: boolean }>>();

function readSymbol(url: string) {
  const pending = pendingSymbolRequests.get(url);
  if (pending) return pending;

  const request = fetch(url, { signal: AbortSignal.timeout(HISTORY_TIMEOUT_MS) })
    .then(async (response) => {
      const info = await response.json();
      if (response.ok === false || !info || info.s === 'error') throw new Error('Symbol not found');
      return { info, fallback: response.headers?.get('X-Symbol-Cache') === 'FALLBACK' };
    })
    .finally(() => pendingSymbolRequests.delete(url));
  pendingSymbolRequests.set(url, request);
  return request;
}

function readServerTime(url: string): Promise<ServerTimeSample | undefined> {
  const cached = serverTimeSamples.get(url);
  if (cached && performance.now() - cached.receivedAt < SERVER_TIME_TTL_MS) {
    return Promise.resolve(cached);
  }
  const pending = pendingServerTimes.get(url);
  if (pending) return pending;

  // Give the shared request its own lifetime. Closing one pane should not
  // cancel the clock lookup for the other panes.
  const request = fetch(url, { signal: AbortSignal.timeout(5000) })
    .then(async (response) => {
      if (!response.ok) return undefined;
      const seconds = Number(await response.text());
      if (!Number.isSafeInteger(seconds) || seconds <= 0) return undefined;
      const sample = { seconds, receivedAt: performance.now() };
      serverTimeSamples.set(url, sample);
      return sample;
    })
    .catch(() => undefined)
    .finally(() => pendingServerTimes.delete(url));
  pendingServerTimes.set(url, request);
  return request;
}

/**
 * One loaded series: every bar we hold for a (symbol, resolution), ascending.
 *
 * The library pages backwards in small windows, and each page used to be its own
 * network request. Upstream latency turns out to be per-request rather than
 * per-byte — 60 years of daily bars costs the same as one month — so a series is
 * fetched once at full width and every later page is a slice of `bars`.
 */
interface Series {
  bars: any[];
  /** Earliest time (seconds) actually covered by the returned bars. Providers may page. */
  coveredFrom: number;
  /** True once the provider is known to have nothing older. */
  complete: boolean;
  /**
   * How much history the next page should ask for, doubling as the user keeps
   * scrolling. Small pages keep each one cheap; growing them stops a determined
   * scroll back through months from costing a request per screenful.
   */
  chunkSeconds: number;
  fetchedAt: number;
  /** The provider knows older bars exist beyond an empty requested window. */
  nextTime?: number;
}

/**
 * Outcome of loading a series. Modelled as a value rather than as callbacks so a
 * single in-flight request can be shared between the prefetch and the library's
 * own request, and each caller can react to it in its own way.
 */
type SeriesLoad =
  | { kind: 'series'; series: Series }
  | { kind: 'noData'; nextTime?: number }
  | { kind: 'error'; reason: string }
  | { kind: 'aborted' };

interface Subscription {
  /** This subscription's own id, so `emit` can address its frame buffer. */
  uid: string;
  symbolInfo: any;
  resolution: string;
  apiSymbol: string;
  lookback: number;
  /** Time (ms) of the most recent bar handed to the listener. */
  lastBarTime: number | null;
  /**
   * The most recent bar itself, which a live tick folds into.
   *
   * Kept beside `lastBarTime` rather than derived from the series cache: realtime
   * bars never enter that cache, so it is the only place the forming bar's open,
   * high, low and — crucially — its polled volume survive between ticks.
   */
  lastBar: LiveBar | null;
  lastPollAt: number;
  lastResetAt: number;
  /**
   * Own clock for rollover catch-up polls, kept apart from `lastPollAt`.
   *
   * The refocus throttle (`MIN_REFRESH_GAP_MS`, 30s) is far too coarse here: a
   * bar rolling over within 30s of an ordinary poll — half the time, on a 60s
   * cycle — would be throttled away and the chart would sit still anyway,
   * which is the whole thing being fixed.
   */
  lastRolloverPollAt: number;
  listener: (bar: any) => void;
  onResetCacheNeeded?: () => void;
  controller: AbortController | null;
  interval: ReturnType<typeof setInterval>;
  /** Detaches this subscription from the shared live-tick source. */
  releaseLive: () => void;
  /** Detaches direct crypto trade stream if active. */
  releaseCrypto?: () => void;
  onLiveStatusChange?: (live: boolean) => void;
  lastLiveAt?: number;
  liveStatus?: boolean;
  liveWatchdog?: ReturnType<typeof setInterval>;
}

export class UDFDatafeed {
  private baseUrl: string;
  private symbolCache = new TtlCache<any>(200, 60 * 60_000);
  private seriesCache: Map<string, Series> = new Map();
  private subscriptions: Map<string, Subscription> = new Map();

  /** In-flight loads, so a prefetch and the library's own request share one. */
  private pendingSeries: Map<string, Promise<SeriesLoad>> = new Map();
  /** In-flight history pages, one per series, so a fast scroll cannot stack requests. */
  private pendingExtends: Map<string, Promise<string | undefined>> = new Map();

  /**
   * Newest bar time (ms) handed to the chart by the realtime path, per series.
   *
   * Realtime bars reach the library directly through the subscription callback,
   * which never touches `seriesCache` — so after a few ticks the library holds
   * bars newer than anything the cached series knows about. Serving that stale
   * series to a later first-data request makes the library reject the response
   * as an overlapping-but-not-current range, retry, and get the same answer
   * again, forever. This is the high-water mark that prevents it.
   */
  private realtimeTip: Map<string, number> = new Map();

  private destroyed = false;
  /** Realtime bars waiting for the next animation frame, keyed by subscription. */
  private pendingBars: Map<string, any[]> = new Map();
  private flushHandle = 0;
  /**
   * Releases the connections opened by `prefetch`'s live-stream warm-up, keyed
   * by the symbol each one warmed.
   *
   * Kept separate from the per-subscription `releaseLive` in `Subscription`:
   * these exist before `subscribeBars` has been called at all, and the two are
   * independent listeners on the same shared connection (see `prefetch`) —
   * releasing one must never affect the other.
   *
   * A map rather than a single slot because one datafeed now serves a whole
   * multi-pane layout. When this held one releaser, warming a second symbol
   * released the first, so prefetching eight panes left exactly one warmed and
   * the other seven waited for their own `subscribeBars` to open the stream —
   * the precise latency `prefetch` exists to remove.
   */
  private prewarmLive: Map<string, () => void> = new Map();
  private searchController: AbortController | null = null;
  /** Non-subscription requests, so `destroy()` can cancel them too. */
  private pending: Set<AbortController> = new Set();
  private onVisibility: (() => void) | null = null;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  // ── Internals ──────────────────────────────────────────────────────────────

  /** An abort signal for a one-shot request, tracked so `destroy()` can cancel it. */
  private newSignal(): AbortSignal {
    const controller = new AbortController();
    this.pending.add(controller);
    return controller.signal;
  }

  private settle(signal: AbortSignal) {
    for (const c of this.pending) {
      if (c.signal === signal) { this.pending.delete(c); return; }
    }
  }

  private historyUrl(symbol: string, resolution: string, from: number, to: number): string {
    return `${this.baseUrl}/history?symbol=${encodeURIComponent(symbol)}` +
      `&resolution=${encodeURIComponent(resolution)}&from=${from}&to=${to}`;
  }

  /**
   * The single place bars are built. Both `getBars` and the realtime pulse go
   * through here so the two paths can never disagree about bar shape — and so
   * every emitted bar is structured-cloneable, which matters once the chart runs
   * with `workers.enabled` and callbacks cross a postMessage bridge.
   */
  private mapBars(data: any): any[] {
    const out: any[] = [];
    const len = data.t.length;
    for (let i = 0; i < len; i++) {
      const close = Number(data.c[i]);
      if (!Number.isFinite(close)) continue;
      out.push({
        time: Number(data.t[i]) * 1000,
        open: Number(data.o?.[i] ?? close),
        high: Number(data.h?.[i] ?? close),
        low: Number(data.l?.[i] ?? close),
        close,
        volume: Number(data.v?.[i] ?? 0),
      });
    }
    return alignTrailingBar(out);
  }

  /**
   * Collapses the two spellings UDF allows for the same resolution.
   *
   * The library normalises `D` to `1D` before calling `getBars`, while the chart
   * components and the realtime subscription use the short form. Keying a cache
   * on the raw string therefore files one series under `NVDA-D` and another under
   * `NVDA-1D`, so the prefetch never matches the request it was meant to satisfy
   * and every chart load pays for two full-history fetches instead of one.
   */
  private normalizeResolution(resolution: string): string {
    const upper = resolution.toUpperCase();
    if (upper === 'D' || upper === '1D') return 'D';
    if (upper === 'W' || upper === '1W') return 'W';
    if (upper === 'M' || upper === '1M') return 'M';
    return resolution;
  }

  private seriesKey(apiSymbol: string, resolution: string): string {
    return `${apiSymbol}-${this.normalizeResolution(resolution)}`;
  }

  /** Bounded LRU. Map preserves insertion order, so the first key is the oldest. */
  private storeSeries(key: string, series: Series) {
    if (this.seriesCache.has(key)) this.seriesCache.delete(key);
    this.seriesCache.set(key, series);
    while (this.seriesCache.size > MAX_HISTORY_CACHE_ENTRIES) {
      const oldest = this.seriesCache.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      this.seriesCache.delete(oldest);
    }
    this.reportCacheSize();
  }

  /** Guarded on `.on` because the bar tally walks every cache entry. */
  private reportCacheSize() {
    if (!chartMetrics.on) return;
    let bars = 0;
    for (const entry of this.seriesCache.values()) bars += entry.bars.length;
    chartMetrics.setSeries(this.seriesCache.size, bars);
  }

  /** Index of the first bar at or after `timeMs`. Bars are always ascending. */
  private lowerBound(bars: any[], timeMs: number): number {
    let lo = 0, hi = bars.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (bars[mid].time < timeMs) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /**
   * Wraps a history fetch so every call site records the same shape. The headers
   * are the interesting part: `X-Cache` gives the hit rate and `Server-Timing`
   * separates provider latency from our own overhead.
   */
  private async fetchHistory(url: string, signal: AbortSignal): Promise<any> {
    // Everything metrics-related is behind this flag, so a normal page load does
    // no timing calls and no header reads at all.
    const measuring = chartMetrics.on;
    const started = measuring ? performance.now() : 0;
    try {
      const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(HISTORY_TIMEOUT_MS)]) });
      const data = await res.json();
      if (measuring) {
        chartMetrics.recordHistory({
          ms: performance.now() - started,
          cache: readCacheOutcome((name) => res.headers?.get(name) ?? null),
          serverTiming: res.headers?.get('Server-Timing') ?? null,
          bars: Array.isArray(data?.t) ? data.t.length : 0,
        });
      }
      return data;
    } catch (e) {
      // An abort is a torn-down chart, not a failure worth counting.
      if (measuring && (e as { name?: string })?.name !== 'AbortError') chartMetrics.recordHistoryError();
      throw e;
    }
  }

  private evictHistoryFor(apiSymbol: string, resolution: string) {
    this.seriesCache.delete(this.seriesKey(apiSymbol, resolution));
    this.reportCacheSize();
  }

  private extractExchangeFromSymbol(symbol: string): string {
    const s = symbol.toUpperCase();

    const suffixMap: Record<string, string> = {
      '.PA': 'EURONEXT', '.AS': 'EURONEXT', '.BR': 'EURONEXT',
      '.LS': 'EURONEXT', '.MI': 'EURONEXT', '.OL': 'EURONEXT',
      '.DE': 'XETRA', '.F': 'FWB', '.L': 'LSE', '.VI': 'VIE',
      '.HK': 'HKEX', '.T': 'TSE', '.TO': 'TSX', '.V': 'TSXV',
      '.SA': 'BOVESPA', '.MX': 'BMV', '.SI': 'SGX', '.SS': 'SSE',
      '.SZ': 'SZSE', '.JK': 'IDX', '.KS': 'KRX', '.TW': 'TWSE',
      '.TA': 'TASE', '.ST': 'STO', '.NS': 'NSE', '.BO': 'BSE',
      '.EL': 'ATHEN', '.KL': 'BURSA', '.BK': 'SET',
      '.SW': 'SIX', '.AT': 'VIE', '.MT': 'MALTA', '.BA': 'BYMA',
      '.CR': 'BVCR', '.IS': 'ISE', '.CO': 'CPH', '.HE': 'HEL',
      '.IR': 'ISE', '.IC': 'ICE', '.PR': 'BVCV', '.UR': 'MVB',
      '.AX': 'ASX',
    };

    const suffixes = Object.keys(suffixMap).sort((a, b) => b.length - a.length);
    for (const suffix of suffixes) {
      if (s.endsWith(suffix)) return suffixMap[suffix];
    }

    if (s.includes('USDT') || s.includes('BTC') || s.includes('ETH')) return 'BINANCE';
    return 'NASDAQ';
  }

  /**
   * Fallback only. /api/tradingview/symbols is the source of truth for `timezone`,
   * which it keeps beside the matching `session` string.
   *
   * This map exists for one specific case: that route is served with
   * `s-maxage=86400`, so a CDN can keep serving a pre-fix payload — exchange-local
   * session times paired with 'Etc/UTC' — for up to a day after a deploy. Reading
   * that verbatim puts NASDAQ's session five hours early, which misplaces intraday
   * session boundaries and makes the v32 bar-close countdown wrong. `resolveTimezone`
   * detects that specific inconsistent pairing and repairs it from here.
   */
  private static EXCHANGE_TZ: Record<string, string> = {
    NASDAQ: 'America/New_York', NYSE: 'America/New_York', AMEX: 'America/New_York',
    ARCA: 'America/New_York', BATS: 'America/New_York', OTC: 'America/New_York',
    TSX: 'America/Toronto', TSXV: 'America/Toronto',
    BOVESPA: 'America/Sao_Paulo', BMV: 'America/Mexico_City', BYMA: 'America/Argentina/Buenos_Aires',
    LSE: 'Europe/London', EURONEXT: 'Europe/Paris', XETRA: 'Europe/Berlin',
    FWB: 'Europe/Berlin', SIX: 'Europe/Zurich', VIE: 'Europe/Vienna',
    STO: 'Europe/Stockholm', CPH: 'Europe/Copenhagen', HEL: 'Europe/Helsinki',
    ISE: 'Europe/Dublin', ICE: 'Atlantic/Reykjavik', ATHEN: 'Europe/Athens',
    MALTA: 'Europe/Malta', TASE: 'Asia/Jerusalem',
    TSE: 'Asia/Tokyo', HKEX: 'Asia/Hong_Kong', SSE: 'Asia/Shanghai',
    SZSE: 'Asia/Shanghai', KRX: 'Asia/Seoul', SGX: 'Asia/Singapore',
    TWSE: 'Asia/Taipei', IDX: 'Asia/Jakarta', BURSA: 'Asia/Kuala_Lumpur',
    SET: 'Asia/Bangkok', NSE: 'Asia/Kolkata', BSE: 'Asia/Kolkata',
    ASX: 'Australia/Sydney',
    BINANCE: 'Etc/UTC', COINBASE: 'Etc/UTC',
  };

  /**
   * Prefers the timezone the symbol API reports; the map is only consulted when that
   * is absent or provably inconsistent with the session it came with.
   */
  private resolveTimezone(exchange: string, session: string, reported?: string): string {
    const mapped = UDFDatafeed.EXCHANGE_TZ[exchange.toUpperCase()];

    // A round-the-clock session is in UTC by definition, whatever was reported.
    if (session === '24x7') return 'Etc/UTC';

    // Trust the API, unless it paired a non-24x7 (therefore exchange-local) session
    // with 'Etc/UTC' — the one combination known to be a stale-payload artefact.
    if (reported && !(reported === 'Etc/UTC' && mapped)) return reported;

    return mapped || reported || 'Etc/UTC';
  }

  /**
   * How much history loads before the user has scrolled anywhere.
   *
   * Deliberately small, and deliberately not the same number as
   * `maxHistorySeconds`. This used to be one eager window that pulled the
   * provider's whole retention on the first request — sixty years of daily bars
   * — which meant roughly 120,000 bar objects allocated on the main thread
   * across eight panes before anything was on screen, and made the eager window
   * double as a hard wall on how far back anyone could ever scroll.
   *
   * Initial density follows the resolution, the way a terminal behaves: someone
   * opening 1-minute bars wants today, not two months of them.
   */
  private initialWindowSeconds(resolution: string): number {
    const upper = resolution.toUpperCase();
    if (upper === 'M' || upper === '1M') return 10 * YEAR_SECONDS;
    if (upper === 'W' || upper === '1W') return 5 * YEAR_SECONDS;
    // Generous on purpose: daily is the default view, and this is still ~30x
    // lighter than before while keeping ordinary panning entirely in memory.
    if (upper === 'D' || upper === '1D') return 2 * YEAR_SECONDS;

    const minutes = parseInt(resolution, 10);
    if (!Number.isFinite(minutes) || minutes <= 0) return 30 * DAY_SECONDS;
    if (minutes >= 30) return 30 * DAY_SECONDS;
    if (minutes >= 15) return 14 * DAY_SECONDS;
    if (minutes >= 5) return 5 * DAY_SECONDS;
    // Two days rather than one, so a Monday morning opens on Friday's session
    // instead of an empty chart.
    return 2 * DAY_SECONDS;
  }

  /**
   * How far back paging may go before the provider genuinely has nothing.
   *
   * These are Yahoo's retention limits rather than preferences: 1-minute data
   * thins out around a month (and is capped at 8 days per request, which
   * lib/history-chunks.ts exists to work around), the other intraday
   * resolutions stop near 60 days, hourly near 730. Daily and up have no
   * practical limit, so paging there ends when the provider returns nothing.
   */
  private maxHistorySeconds(resolution: string): number {
    const upper = resolution.toUpperCase();
    if (upper === 'D' || upper === '1D' || upper === 'W' || upper === '1W'
      || upper === 'M' || upper === '1M') return Infinity;

    const minutes = parseInt(resolution, 10);
    if (!Number.isFinite(minutes) || minutes <= 0) return 59 * DAY_SECONDS;
    if (minutes >= 60) return 729 * DAY_SECONDS;
    if (minutes === 1) return 30 * DAY_SECONDS;
    return 59 * DAY_SECONDS;
  }

  /**
   * Rounds up to the next bucket so concurrent viewers share a URL. Without this
   * `to` comes straight from the viewport and is unique per user, which is why
   * the cache hit rate was ~0% however long the TTLs were set.
   */
  private snapUp(seconds: number): number {
    return Math.ceil(seconds / CANONICAL_BUCKET_SECONDS) * CANONICAL_BUCKET_SECONDS;
  }

  /**
   * How far back a realtime poll looks. Must reliably contain at least 2 bars, since
   * `handlePulse` needs the previously-reported bar to still be in the window.
   *
   * Mirrors the library's `periodLengthSeconds(resolution, 10)` — the 10 periods are
   * chosen specifically to survive holidays. The intraday arm is clamped so a 1m chart
   * doesn't ship six hours of bars on every poll.
   */
  private lookbackSeconds(resolution: string): number {
    const upper = resolution.toUpperCase();
    if (upper === 'M' || upper === '1M') return 310 * DAY_SECONDS;
    if (upper === 'W' || upper === '1W') return 70 * DAY_SECONDS;
    if (upper === 'D' || upper === '1D') return 10 * DAY_SECONDS;

    const minutes = parseInt(resolution, 10);
    if (!Number.isFinite(minutes) || minutes <= 0) return 6 * 3600;
    return Math.min(Math.max(minutes * 60 * 10, 2 * 3600), 2 * DAY_SECONDS);
  }

  // ── Datafeed API ───────────────────────────────────────────────────────────
  // Arrow-function properties throughout: the library calls these detached.

  /**
   * Served from a constant rather than from /api/tradingview/config.
   *
   * The configuration is static, and the library will not resolve a symbol or
   * request a single bar until this has called back — so fetching it put a whole
   * network round trip at the very head of the critical path for no information.
   * The library requires the callback to be asynchronous, not networked.
   */
  onReady = (callback: (config: any) => void) => {
    setTimeout(() => { if (!this.destroyed) callback(DATAFEED_CONFIG); }, 0);
  };

  getTimescaleMarks = (symbolInfo: any, from: number, to: number, onDataCallback: (marks: any[]) => void) => {
    const symbol = String(symbolInfo?.ticker || symbolInfo?.name || '');
    const fromDate = new Date(from * 1000).toISOString().slice(0, 10);
    const toDate = new Date(to * 1000).toISOString().slice(0, 10);
    const signal = this.newSignal();
    fetch(`/api/corporate-events?symbol=${encodeURIComponent(symbol)}&from=${fromDate}&to=${toDate}`, { signal })
      .then((response) => response.json())
      .then((payload) => onDataCallback((payload.events ?? []).map((event: any) => ({
        id: event.id, time: event.time, color: '#f59e0b', label: 'E',
        tooltip: [`Earnings · ${event.date}`, event.timing !== 'unknown' ? event.timing.replaceAll('-', ' ') : 'Timing unavailable'],
      }))))
      .catch(() => onDataCallback([]))
      .finally(() => this.settle(signal));
  };

  searchSymbols = (userInput: string, exchange: string, symbolType: string, onResultReadyCallback: (results: any[]) => void) => {
    if (!userInput) return onResultReadyCallback([]);

    // Drop any in-flight search so a slow earlier keystroke can't overwrite a newer one.
    this.searchController?.abort();
    const controller = new AbortController();
    this.searchController = controller;

    const params = new URLSearchParams({ query: userInput, limit: '30' });
    if (exchange) params.set('exchange', exchange);
    if (symbolType) params.set('type', symbolType);

    fetch(`${this.baseUrl}/search?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((results) => onResultReadyCallback(Array.isArray(results) ? results : []))
      .catch(() => { if (!controller.signal.aborted) onResultReadyCallback([]); });
  };

  /**
   * Resolves a symbol, sharing one request between concurrent callers.
   *
   * The dedupe matters because of `prefetch`: it and the library's own
   * `resolveSymbol` ask for the same symbol at almost the same moment, and
   * without this they would each issue a request — turning an optimisation into
   * an extra round trip.
   */
  private ensureSymbol(decodedSymbol: string): Promise<any> {
    const cached = this.symbolCache.get(decodedSymbol);
    if (cached) return Promise.resolve(cached);

    // The shared request has its own timeout so disposing one chart leaves the
    // other callers' symbol lookup intact.
    return readSymbol(`${this.baseUrl}/symbols?symbol=${encodeURIComponent(decodedSymbol.toUpperCase())}`)
      .then(({ info: symbolInfo, fallback }) => {
        const exchange = symbolInfo.exchange || this.extractExchangeFromSymbol(decodedSymbol);
        const session = symbolInfo.session || '24x7';
        const info = {
          name: symbolInfo.name || decodedSymbol,
          ticker: decodedSymbol,
          description: symbolInfo.description || decodedSymbol,
          exchange,
          type: symbolInfo.type || 'stock',
          session,
          timezone: this.resolveTimezone(exchange, session, symbolInfo.timezone),
          minmov: symbolInfo.minmov || 1,
          pricescale: symbolInfo.pricescale || 100,
          has_intraday: true,
          has_daily: true,
          has_weekly_and_monthly: true,
          supported_resolutions: symbolInfo.supported_resolutions || ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
          currency_code: symbolInfo.currency_code,
          // `logo` is not a LibrarySymbolInfo field; the library reads `logo_urls`.
          // Routed through our own origin because the library requests logos
          // cross-origin and the upstream CDN sends no CORS header, so every
          // direct load is blocked by the browser.
          // Always provide a dynamic symbol fallback. Finnhub covers many US
          // equities, while the symbol resolver covers indices, futures,
          // crypto and international listings without bundled logo files.
          logo_urls: [chartInstrumentLogoUrl(decodedSymbol, symbolInfo.type, symbolInfo.logo)] as [string],
        };
        if (!fallback && !this.destroyed) this.symbolCache.set(decodedSymbol, info);
        return info;
      });
  }

  resolveSymbol = (
    symbolName: string,
    onSymbolResolvedCallback: (symbolInfo: any) => void,
    onResolveErrorCallback: (reason: string) => void,
    extension?: unknown
  ) => {
    void extension;
    const decodedSymbol = decodeURIComponent(symbolName);

    const cached = this.symbolCache.get(decodedSymbol);
    if (cached) return onSymbolResolvedCallback(cached);

    this.ensureSymbol(decodedSymbol)
      .then((info) => { if (!this.destroyed) onSymbolResolvedCallback(info); })
      .catch(() => { if (!this.destroyed) onResolveErrorCallback('Symbol not found'); });
  };

  /**
   * Warms the symbol, its history and the live connection before the library
   * asks for any of them.
   *
   * Called at mount, in parallel with the 2.1MB library bundle download. All
   * three are then already in flight — usually already answered — by the time
   * the library boots and calls `resolveSymbol`/`getBars`/`subscribeBars`, so
   * their latency disappears behind a download that had to happen anyway.
   *
   * The live connection matters here specifically because `subscribeBars` is
   * the library's own call, made only after `resolveSymbol` and the first
   * `getBars` have both completed — i.e. after the bundle has downloaded and
   * history has loaded. Without warming it here, the `EventSource` to the
   * stream worker does not even begin connecting until the chart is otherwise
   * fully up, which on a cold cache is several real seconds of a live feed
   * doing nothing before it has even tried.
   *
   * The listener is a no-op: nothing needs these ticks yet. Its only job is to
   * hold the shared connection open, via the same refcounting that already
   * lets two charts on one symbol share a connection (see lib/live-ticks.ts)
   * — the real listener `subscribeBars` attaches later for the same symbol is
   * just a second listener on a connection that is, by then, already open.
   *
   * History and the stream are released when this chart unmounts. The symbol
   * request is shared with other charts and has a bounded timeout.
   */
  prefetch = (symbol: string, resolution: string) => {
    if (this.destroyed || !symbol) return;
    // Rejections are handled by whoever actually needs the data; a failed warm-up
    // must not surface as an unhandled rejection.
    this.ensureSymbol(symbol).catch(() => {});
    this.ensureSeries(this.seriesKey(symbol, resolution), symbol, resolution, Infinity)
      .catch(() => {});

    this.warmLive(symbol);
  };

  /**
   * Holds the live stream open for `symbol` without pulling any history.
   *
   * The cheap half of `prefetch`, split out because the two halves scale
   * differently. History is a full window per symbol — real bandwidth and real
   * memory — so a grid only prefetches its first few panes. Warming the stream
   * costs one listener on a connection that is being opened anyway, so it
   * should cover *every* symbol on screen.
   *
   * Conflating them is a bug with a specific shape: `lib/live-ticks.ts`
   * rebuilds its EventSource whenever the symbol set changes, debounced by
   * 250ms, so any symbol not warmed inside that first window arrives later as
   * its own reconnect. An eight-pane grid warming only four measured four
   * connections opened and three torn down, each teardown dropping ticks for
   * every pane already connected.
   */
  warmLive = (symbol: string) => {
    if (this.destroyed || !symbol) return;
    // Idempotent per symbol: warming one already held would otherwise stack a
    // second no-op listener that nothing ever releases.
    if (!this.prewarmLive.has(symbol)) {
      this.prewarmLive.set(symbol, liveTicks.subscribe(symbol, () => {}));
    }
  };

  /**
   * Warms exactly `symbols` and releases every other warm this datafeed holds.
   *
   * Declarative on purpose — the caller states what is on screen rather than
   * tracking what changed. A grid that shrinks from eight panes to four would
   * otherwise keep asking the stream for eight symbols for the rest of the
   * session, because a warm, unlike a chart's own subscription, has no
   * component unmounting to release it.
   *
   * Additions happen before removals so the set never momentarily empties,
   * which would close the shared connection and immediately reopen it.
   */
  retainLiveWarm = (symbols: string[]) => {
    if (this.destroyed) return;
    const wanted = new Set(symbols.filter(Boolean));

    for (const symbol of wanted) this.warmLive(symbol);

    for (const [symbol, release] of this.prewarmLive) {
      if (wanted.has(symbol)) continue;
      release();
      this.prewarmLive.delete(symbol);
    }
  };

  /**
   * Answers a page request out of an already-loaded series.
   *
   * `countBack` takes priority over `from` — the library documents it as the exact
   * number of bars it wants ending at `to`, and honouring only `from` leaves the
   * leftmost screenful short on resolutions where a window spans few sessions.
   *
   * When the window itself is empty but older bars are held, this reports
   * `nextTime` rather than `noData` alone. That distinction is the difference
   * between "keep paging from here" and "history ends here": a viewport parked on
   * a weekend is empty but is emphatically not the start of history.
   *
   * Keep `nextTime` in UDF seconds while comparing it with the request window.
   */
  private deliverSlice(series: Series, from: number, to: number, countBack: number,
                       onHistoryCallback: (bars: any[], meta: any) => void) {
    const fromMs = from * 1000;
    const toMs = to * 1000;
    const start = this.lowerBound(series.bars, fromMs);
    const end = this.lowerBound(series.bars, toMs); // TradingView requires [from, to).

    let slice = series.bars.slice(start, end);
    if (countBack > 0 && slice.length < countBack) {
      slice = series.bars.slice(Math.max(0, end - countBack), end);
    }
    // `slice` is shallow, so these are the very objects held in the cache, and
    // TradingView's docs are explicit that the library may modify the bars it
    // is handed. Copy the delivered window — a screenful, not the whole series
    // — so a mutation cannot corrupt what every later pan reads back.
    slice = slice.map((b: any) => ({ ...b }));

    chartMetrics.markFirstBars();

    if (slice.length > 0) return onHistoryCallback(slice, { noData: false });

    const older = start > 0 ? series.bars[start - 1] : null;
    const nextTime = older ? Math.floor(older.time / 1000) : series.nextTime;
    return onHistoryCallback([], nextTime != null && nextTime < to
      ? { noData: true, nextTime }
      : { noData: true });
  }

  private historyCallbacks = new Set<ReturnType<typeof setTimeout>>();

  getBars = (symbolInfo: any, resolution: string, periodParams: any, onHistoryCallback: (bars: any[], meta: any) => void, onErrorCallback: (reason: string) => void) => {
    if (this.destroyed) return;
    // Even cache hits must cross a task boundary. TradingView can request another
    // page from inside its callback; synchronous replies recurse and freeze 1m.
    const defer = (deliver: () => void) => {
      const timer = setTimeout(() => {
        this.historyCallbacks.delete(timer);
        if (!this.destroyed) deliver();
      }, 0);
      this.historyCallbacks.add(timer);
    };
    this.requestHistory(symbolInfo.ticker || symbolInfo.name, resolution, periodParams,
      (bars, meta) => {
        // UDF returns seconds. TradingView 33 expects milliseconds on this callback.
        const historyMeta = typeof meta.nextTime === 'number'
          ? { ...meta, nextTime: meta.nextTime * 1000 }
          : meta;
        defer(() => onHistoryCallback(bars, historyMeta));
      },
      (error) => defer(() => onErrorCallback(error)));
  };

  private requestHistory(
    apiSymbol: string,
    resolution: string,
    { from, to, countBack = 0, firstDataRequest }: {
      from: number; to: number; countBack?: number; firstDataRequest?: boolean;
    },
    onHistoryCallback: (bars: any[], meta: any) => void,
    onErrorCallback: (reason: string) => void,
  ) {
    const key = this.seriesKey(apiSymbol, resolution);
    const series = this.seriesCache.get(key);

    if (series) {
      // A first-data request re-reads the right-hand edge, where the forming bar
      // lives; a paging request never can, so it always answers from memory.
      //
      // "Stale" has two meanings here, and the second one is not an optimisation
      // but a correctness requirement: if the realtime path has already handed
      // the chart a bar newer than this series holds, replying from the series
      // gives the library an overlapping range that stops short of what it has.
      // It rejects that, retries, and — because a cached answer is deterministic
      // — gets the identical response forever. Always go back to the network.
      const tip = series.bars.length ? series.bars[series.bars.length - 1].time : -Infinity;
      const behindRealtime = tip < (this.realtimeTip.get(key) ?? -Infinity);
      const stale = firstDataRequest
        && (behindRealtime || Date.now() - series.fetchedAt >= SERIES_TTL_MS);
      if (!stale) {
        if (from >= series.coveredFrom || series.complete) {
          this.storeSeries(key, series); // refresh LRU position
          return this.deliverSlice(series, from, to, countBack, onHistoryCallback);
        }
        return this.extendSeries(key, series, apiSymbol, resolution, from, to, countBack,
                                 onHistoryCallback, onErrorCallback);
      }
    }

    this.loadSeries(key, apiSymbol, resolution, from, to, countBack,
                    onHistoryCallback, onErrorCallback);
  }

  /**
   * First load of a series: fetch the widest window the provider will serve in one
   * request, not the narrow window the library asked for. Costs the same upstream
   * and makes every later page free.
   *
   * Deduped by key so that `prefetch` and the library's own first `getBars` — which
   * arrive within a few hundred milliseconds of each other — share one request
   * rather than each issuing their own.
   */
  private ensureSeries(key: string, apiSymbol: string, resolution: string,
                       from: number, to?: number): Promise<SeriesLoad> {
    const inflight = this.pendingSeries.get(key);
    if (inflight) return inflight;

    const now = this.snapUp(Math.floor(Date.now() / 1000));
    // The library may already have moved to the last trading session. Anchoring
    // every request to now repeats an empty weekend window forever.
    let windowTo = Math.min(now, this.snapUp(to ?? now));
    // Clamped at the epoch: 60 years back from today is 1966, and a negative
    // `from` would travel through the cache key and out to the provider as a
    // negative Unix timestamp. No free provider serves pre-1970 daily bars, so
    // this costs nothing and keeps every downstream consumer on safe values.
    const retention = this.maxHistorySeconds(resolution);
    const floor = Number.isFinite(retention) ? Math.max(0, now - retention) : 0;
    // Switching from daily to 1m may initially retain a year-wide viewport.
    // Never send that obsolete range to an intraday endpoint with a hard limit.
    const openingWindow = this.initialWindowSeconds(resolution);
    // Intraday switches inherit the old viewport before the library recalculates
    // it. Open with a small recent window; older data is paged only on demand.
    const intraday = /^\d+$/.test(resolution);
    const canonicalResolution = this.normalizeResolution(resolution);
    const daily = canonicalResolution === 'D';
    const requestLimit = maxHistoryWindowSeconds(canonicalResolution) ?? Infinity;
    const startOfWindow = () => Math.max(floor, windowTo - requestLimit,
      intraday ? windowTo - openingWindow : Math.min(from, windowTo - openingWindow));
    let windowFrom = startOfWindow();
    const signal = this.newSignal();

    const loadOpeningWindow = async () => {
      // A short intraday window can contain only closed sessions. Follow the
      // server's cursor internally so countBack can still receive real bars.
      // Bound gap traversal and require a strictly decreasing end on each step.
      for (let gaps = 0; ; gaps++) {
        if (windowFrom >= windowTo) return { s: 'no_data' };
        const [requestFrom, requestTo] = daily
          ? alignDailyHistoryWindow(windowFrom, windowTo) : [windowFrom, windowTo];
        const data = await this.fetchHistory(this.historyUrl(
          daily ? apiSymbol.toUpperCase() : apiSymbol, daily ? canonicalResolution : resolution, requestFrom, requestTo,
        ), signal);
        if (data?.s === 'ok') windowFrom = requestFrom;
        const nextTime = Number(data?.nextTime);
        if (data?.s !== 'no_data' || !Number.isFinite(nextTime) || nextTime < floor
          || nextTime >= windowFrom || gaps >= 3) return data;
        const nextTo = this.snapUp(nextTime + 1); // include the last available bar, even on a minute boundary
        if (nextTo >= windowTo) return data;
        windowTo = nextTo;
        windowFrom = startOfWindow();
      }
    };

    const request: Promise<SeriesLoad> = loadOpeningWindow()
      .then((data): SeriesLoad => {
        this.settle(signal);

        if (data?.s === 'ok' && Array.isArray(data.t)) {
          const bars = this.mapBars(data);
          const series: Series = {
            bars,
            // A 100/300-candle exchange page is not the whole requested window.
            // Claiming windowFrom here prevents the next older page from loading.
            coveredFrom: Number.isFinite(data.coveredFrom) ? Math.max(windowFrom, data.coveredFrom) : windowFrom,
            // Never complete on arrival now. The initial window is a view, not
            // the whole history, so whether anything older exists is a question
            // only the provider can answer — and it answers it by returning an
            // empty page. Declaring completeness here is what used to wall the
            // chart at the eager window.
            complete: false,
            chunkSeconds: this.initialWindowSeconds(resolution),
            fetchedAt: Date.now(),
          };
          this.storeSeries(key, series);
          return { kind: 'series', series };
        }
        if (data?.s === 'no_data') return { kind: 'noData', nextTime: data.nextTime };
        // Not `noData` — that makes the library mark end-of-data and stop paging
        // this range permanently on what may be a transient failure.
        return { kind: 'error', reason: data?.errmsg || 'history request failed' };
      })
      .catch((e): SeriesLoad => {
        this.settle(signal);
        if (e?.name === 'AbortError') return { kind: 'aborted' };
        return { kind: 'error', reason: e?.message || 'history request failed' };
      })
      .finally(() => {
        // Only clear the slot if it is still ours; a later load may own it.
        if (this.pendingSeries.get(key) === request) this.pendingSeries.delete(key);
      });

    this.pendingSeries.set(key, request);
    return request;
  }

  private loadSeries(key: string, apiSymbol: string, resolution: string,
                     from: number, to: number, countBack: number,
                     onHistoryCallback: (bars: any[], meta: any) => void,
                     onErrorCallback: (reason: string) => void) {
    this.ensureSeries(key, apiSymbol, resolution, from, to).then((result) => {
      if (this.destroyed || result.kind === 'aborted') return;

      if (result.kind === 'series') {
        // Historical/replay windows entirely left of the small opening window
        // still page backwards. A recent interval switch does not eagerly do so.
        if (from < result.series.coveredFrom && to <= result.series.coveredFrom && !result.series.complete) {
          return this.extendSeries(key, result.series, apiSymbol, resolution, from, to, countBack, onHistoryCallback, onErrorCallback);
        }
        return this.deliverSlice(result.series, from, to, countBack, onHistoryCallback);
      }
      chartMetrics.markFirstBars();
      if (result.kind === 'noData') {
        return onHistoryCallback([], {
          noData: true,
          ...(result.nextTime ? { nextTime: result.nextTime } : {}),
        });
      }
      onErrorCallback(result.reason);
    });
  }

  /**
   * Loads the next page of older bars and prepends it.
   *
   * Every resolution reaches here now, not just intraday: the initial load is a
   * view rather than the whole history, so daily pages too once the user
   * scrolls past two years. Pages grow as they go, so scrolling back a long way
   * costs a handful of requests rather than one per screenful.
   */
  private extendSeries(key: string, series: Series, apiSymbol: string, resolution: string,
                       from: number, to: number, countBack: number,
                       onHistoryCallback: (bars: any[], meta: any) => void,
                       onErrorCallback: (reason: string) => void) {
    // One page per series at a time. Without this, a fast scroll fires a fresh
    // request per frame per pane — eight panes stacking uncancelled round trips
    // at ~320ms each — because nothing here was ever registered as in flight.
    const inflight = this.pendingExtends.get(key);
    if (inflight) {
      inflight.then((error) => {
        if (this.destroyed) return;
        // Share failures as well as successes. A failed page must not turn each
        // waiting chart request into a fresh automatic network retry.
        if (error) return onErrorCallback(error);
        // Recheck the cache with the callbacks from the original getBars call.
        this.requestHistory(apiSymbol, resolution,
          { from, to, countBack, firstDataRequest: false },
          onHistoryCallback, onErrorCallback);
      });
      return;
    }

    const chunkTo = series.coveredFrom;
    const requestLimit = maxHistoryWindowSeconds(this.normalizeResolution(resolution)) ?? Infinity;
    const span = Math.min(requestLimit, Math.max(series.chunkSeconds, chunkTo - from));
    const floor = this.maxHistorySeconds(resolution) === Infinity
      ? 0
      : Math.max(0, this.snapUp(Math.floor(Date.now() / 1000)) - this.maxHistorySeconds(resolution));
    const chunkFrom = Math.max(floor, chunkTo - span);

    // Already at the provider's retention edge — asking again returns the same
    // nothing, and the library would page forever on the empty answer.
    if (chunkFrom >= chunkTo) {
      const capped: Series = { ...series, complete: true };
      this.storeSeries(key, capped);
      return this.deliverSlice(capped, from, to, countBack, onHistoryCallback);
    }

    const signal = this.newSignal();
    let failure: string | undefined;
    const fail = (reason: string) => { failure = reason; onErrorCallback(reason); };
    const daily = this.normalizeResolution(resolution) === 'D';
    const [requestFrom, requestTo] = daily
      ? alignDailyHistoryWindow(chunkFrom, chunkTo) : [chunkFrom, chunkTo];
    const request = this.fetchHistory(this.historyUrl(
      daily ? apiSymbol.toUpperCase() : apiSymbol, daily ? 'D' : resolution, requestFrom, requestTo,
    ), signal)
      .then((data) => {
        this.settle(signal);
        if (this.destroyed) return;

        // "Nothing came back" and "the request failed" are the same shape on the
        // wire and could not be more different in meaning. Only the provider
        // actually saying `no_data` — or returning an empty but valid page — is
        // the start of history; anything else is a failure, and treating it as
        // the start of history writes `complete: true` into the cache, where it
        // walls that symbol for the rest of the session. One bad response used
        // to be enough to make a chart look permanently short of data.
        const ok = data?.s === 'ok' && Array.isArray(data.t);
        if (!ok && data?.s !== 'no_data') {
          return fail(data?.errmsg || 'history request failed');
        }

        const older = ok ? this.mapBars(data) : [];
        // Guard the seam by index rather than by filtering the whole page: a
        // provider that returns an inclusive boundary bar would duplicate it,
        // and the library draws duplicate times badly.
        const oldestHeld = series.bars.length ? series.bars[0].time : Infinity;
        const cut = this.lowerBound(older, oldestHeld);

        const boundaryOnly = older.length === 1 && older[0].time === oldestHeld;
        if (older.length > 0 && cut === 0 && !boundaryOnly) {
          return fail('History provider returned no older candles. Please retry.');
        }

        const nextTime = Number.isFinite(data.nextTime) && data.nextTime > 0 && data.nextTime < requestFrom
          ? data.nextTime as number : undefined;

        const extended: Series = {
          bars: cut > 0 ? older.slice(0, cut).concat(series.bars) : series.bars,
          coveredFrom: Number.isFinite(data.coveredFrom) ? Math.max(requestFrom, data.coveredFrom) : requestFrom,
          // Nothing older came back, or we have reached the retention edge.
          complete: (older.length === 0 && nextTime == null) || boundaryOnly || (Number.isFinite(data.coveredFrom) ? data.coveredFrom <= floor : requestFrom <= floor),
          chunkSeconds: Math.min(span * 2, this.maxHistorySeconds(resolution), requestLimit),
          fetchedAt: series.fetchedAt,
          nextTime,
        };
        this.storeSeries(key, extended);
        // Large date jumps may need several bounded provider pages. Do not
        // answer "end of history" merely because the first page is still newer
        // than the requested viewport. Preserve the in-flight deduplication.
        if (!extended.complete && nextTime == null && to <= extended.coveredFrom && extended.coveredFrom < series.coveredFrom) {
          this.pendingExtends.get(key)?.then(() => {
            if (!this.destroyed) this.extendSeries(key, extended, apiSymbol, resolution, from, to, countBack, onHistoryCallback, onErrorCallback);
          });
          return;
        }
        this.deliverSlice(extended, from, to, countBack, onHistoryCallback);
      })
      .catch((e) => {
        this.settle(signal);
        if (this.destroyed || e?.name === 'AbortError') return;
        // Keep the cached series intact, but report the failed page. Replaying
        // the same overlapping bars can put the library into a retry loop.
        fail(e?.message || 'history request failed');
      })
      .then(() => failure)
      .finally(() => { this.pendingExtends.delete(key); });

    this.pendingExtends.set(key, request);
  }

  /**
   * Called once per chart session; the library keeps the result as a fixed clock
   * offset. Deliberately never invokes the callback on failure — the library then
   * keeps offset 0 (local clock), which is a safer fallback than a bogus value.
   */
  getServerTime = (callback: (serverTime: number) => void) => {
    if (this.destroyed) return;
    void readServerTime(`${this.baseUrl}/time`).then((sample) => {
      if (this.destroyed || !sample) return;
      const elapsedSeconds = Math.floor((performance.now() - sample.receivedAt) / 1000);
      callback(sample.seconds + elapsedSeconds);
    }).catch(() => {});
  };

  /**
   * Fetches chronological bars strictly AFTER `afterMs` for the Replay engine.
   * Checks the in-memory series cache first, falling back to a network history fetch.
   */
  getBarsAfter = async (symbol: string, resolution: string, afterMs: number, limit = 1000): Promise<any[]> => {
    const bars = await this.getBarsFrom(symbol, resolution, afterMs, limit + 1);
    return bars.filter((bar: any) => bar.time > afterMs).slice(0, limit);
  };

  /**
   * Fetches chronological bars at or after `fromMs` for Bar Replay.
   *
   * Replay starts with the candle the user selected, not the candle after it.
   * Keeping this inclusive operation separate from `getBarsAfter` makes that
   * boundary explicit and preserves the latter's public semantics.
   */
  getBarsFrom = async (symbol: string, resolution: string, fromMs: number, limit = 1000): Promise<any[]> => {
    const key = this.seriesKey(symbol, resolution);
    const cached = this.seriesCache.get(key);
    const fromSec = Math.floor(fromMs / 1000);

    // A recent cache slice is not evidence that it covers an older replay
    // cutoff. Using it would make playback jump straight from the selected
    // date to the first recent cached bar.
    if (cached && cached.bars.length > 0 && fromSec >= cached.coveredFrom) {
      const idx = this.lowerBound(cached.bars, fromMs);
      const slice = cached.bars.slice(idx, idx + limit);
      if (slice.length > 0) {
        return slice.map((b: any) => ({ ...b }));
      }
    }

    // Fallback to network fetch if cache has no future bars
    const nowSec = Math.floor(Date.now() / 1000);
    // The public history route rejects oversized windows. Replay only needs the
    // first forward page, so cap this request at the route/provider window
    // instead of asking from an old cutoff all the way through today.
    const requestWindow = maxHistoryWindowSeconds(resolution);
    const toSec = Math.min(nowSec, fromSec + (requestWindow ?? 30 * DAY_SECONDS));
    if (fromSec >= toSec) return [];

    try {
      const url = this.historyUrl(symbol, resolution, fromSec, toSec);
      const res = await fetch(url);
      if (!res.ok) return [];
      const json = await res.json();
      if (json.s !== 'ok' || !Array.isArray(json.t)) return [];
      const mapped = this.mapBars(json);
      return mapped.filter((b: any) => b.time >= fromMs).slice(0, limit);
    } catch {
      return [];
    }
  };


  // ── Realtime ───────────────────────────────────────────────────────────────

  /**
   * Reconciles a freshly polled window against what the listener has already seen.
   *
   * Follows DataPulseProvider._onSubscriberDataReceived, with three divergences:
   *
   *  1. It flushes every bar from the last-reported one forward, not just the single
   *     preceding bar. The library's 10s pulse can't skip a bar; a 60s pulse that also
   *     pauses on a hidden tab can. With exactly one closed bar this is identical to
   *     the library's behaviour.
   *  2. It does not throw when the window holds fewer than 2 bars. The library throws
   *     there; on a timer that would surface as an unhandled rejection every minute.
   *  3. When the window no longer reaches back far enough to be contiguous with what
   *     was already emitted, it asks the library to reset its cache rather than
   *     emitting a run with a hole in it.
   */
  /**
   * The single place realtime bars reach the chart.
   *
   * Records the high-water mark as well as emitting, because these bars go
   * straight to the library and never enter `seriesCache` — so without this the
   * cached series silently falls behind what the chart already holds.
   */
  private emit(sub: Subscription, bar: any) {
    const key = this.seriesKey(sub.apiSymbol, sub.resolution);
    const tip = this.realtimeTip.get(key) ?? -Infinity;
    if (bar.time > tip) this.realtimeTip.set(key, bar.time);
    // Retained so the next live tick has something to fold into. Every path that
    // reaches the chart goes through here, so this cannot fall behind what the
    // chart holds — which is the same reason `realtimeTip` lives here. Stays
    // synchronous: `getBars` consults both on its next call, and deferring them
    // would let it answer from a series it already knows is behind.
    sub.lastBar = bar as LiveBar;

    // No frames to wait for — a hidden tab stops firing them entirely, and a
    // non-browser caller never had any. Deliver straight through rather than
    // buffering something that would never be flushed.
    if (typeof requestAnimationFrame !== 'function'
      || (typeof document !== 'undefined' && document.hidden)) {
      sub.listener(bar);
      return;
    }

    const queue = this.pendingBars.get(sub.uid);
    if (!queue) {
      this.pendingBars.set(sub.uid, [bar]);
    } else {
      // Coalesce by bar time rather than keeping only the newest. The frequent
      // case is the same forming bar being revised many times a second, which
      // collapses to one delivery; the rare case is a catch-up poll handing
      // over several *distinct* closed bars, and dropping those would leave
      // gaps the chart cannot fill in.
      const last = queue[queue.length - 1];
      if (last && last.time === bar.time) queue[queue.length - 1] = bar;
      else queue.push(bar);
    }

    if (!this.flushHandle) {
      this.flushHandle = requestAnimationFrame(() => this.flushBars());
    }
  }

  /**
   * Hands every buffered bar to its chart, once per animation frame.
   *
   * Eight synced charts each taking a synchronous cross-iframe update on every
   * tick frame is eight main-thread jolts competing with whatever the user is
   * doing. One flush per frame delivers the same data at the rate the screen
   * can actually show it, and satisfies the library's own instruction that
   * datafeed callbacks be invoked asynchronously.
   */
  private flushBars() {
    this.flushHandle = 0;
    if (this.destroyed) return;

    const batch = this.pendingBars;
    this.pendingBars = new Map();

    for (const [uid, bars] of batch) {
      // Unsubscribed between buffering and flushing — its listener is gone.
      const sub = this.subscriptions.get(uid);
      if (!sub) continue;
      for (const bar of bars) {
        // One chart throwing must not stop the others being updated.
        try { sub.listener(bar); } catch { /* ignore */ }
      }
    }
  }

  /**
   * The newest bar already loaded for a series, or null when none is held.
   *
   * The library calls `getBars` before `subscribeBars`, so by the time ticks
   * start arriving the bar the chart is displaying is already in memory. Reusing
   * it costs no request.
   */
  private newestCachedBar(apiSymbol: string, resolution: string): LiveBar | null {
    const series = this.seriesCache.get(this.seriesKey(apiSymbol, resolution));
    if (!series || series.bars.length === 0) return null;
    return series.bars[series.bars.length - 1] as LiveBar;
  }

  /**
   * Folds one live trade into the forming bar.
   *
   * The poll remains the authority: it supplies the open, the volume and every
   * closed bar, and overwrites whatever the ticks did on its next cycle. Ticks
   * only move the right-hand edge between polls, which is the part a viewer
   * reads as "live". `foldTick` never writes volume — the free feed carries a
   * single venue worth a few percent of real volume, so its own figure would be
   * wrong by more than an order of magnitude.
   */
  private handleTick(uid: string, tick: LiveTick) {
    const sub = this.subscriptions.get(uid);
    if (!sub || this.destroyed) return;

    // Same policy as the poll: do no work for a chart nobody is looking at. The
    // next poll on refocus reconciles the bar, so nothing is lost by skipping.
    if (typeof document !== 'undefined' && document.hidden) return;

    // Nothing has reached the listener yet, so there is no forming bar to fold
    // into — adopt the newest one already loaded for the series rather than
    // dropping the tick.
    //
    // Without this a subscription's `lastBar` stays null until the first *poll*
    // sets it, and `subscribeBars` schedules that poll with a bare
    // `setInterval` — no leading call — so it lands a full POLL_INTERVAL_MS
    // (60s) after the chart appears. Every tick in that window was discarded by
    // `foldTick`, freezing every chart for a minute after every load however
    // fast the stream connected. Crypto made it obvious: it ticks constantly,
    // and still showed nothing for the first minute.
    //
    // Lazily here rather than eagerly in `subscribeBars` so the reset path in
    // `handlePulse` keeps its semantics for free: that path nulls `lastBar` and
    // evicts the series together, so this finds nothing and goes on dropping
    // ticks — which is what a chart just told to forget its bars wants — until
    // the library's refetch repopulates the cache and the next tick re-seeds.
    if (!sub.lastBar) sub.lastBar = this.newestCachedBar(sub.apiSymbol, sub.resolution);

    const folded = foldTick(sub.lastBar, { price: tick.price, timeMs: tick.timeMs }, sub.resolution);
    if (!folded) {
      // The bar rolled over on a resolution that cannot open the next one from
      // a tick alone (60m and up, D/W/M — see `opensNewBars`). Nothing will
      // fold until a poll opens it, so bring one forward rather than leaving
      // the chart still for the rest of the cycle.
      //
      // Gated on its own short clock, not the 30s refocus throttle, which would
      // swallow the majority of rollovers on a 60s poll cycle. A busy symbol
      // ticking through a rollover therefore asks at most once every few
      // seconds — and `pollSubscription` ignores the call outright while a
      // request is already in flight, so the ceiling is one extra request per
      // gap, not one per trade.
      if (rolledPastBar(sub.lastBar, { price: tick.price, timeMs: tick.timeMs }, sub.resolution)) {
        const now = Date.now();
        if (now - sub.lastRolloverPollAt >= ROLLOVER_POLL_GAP_MS) {
          sub.lastRolloverPollAt = now;
          this.pollSubscription(uid);
        }
      }
      return;
    }

    // Keep the poll's bookkeeping in step: if a tick opened a new bar, the next
    // pulse must see that as the last reported bar rather than re-flushing from
    // the previous one.
    if (sub.lastBarTime === null || folded.time >= sub.lastBarTime) {
      sub.lastBarTime = folded.time;
    }
    this.emit(sub, folded);
    // Ignore a replayed exchange backlog when deciding whether the feed is live.
    if (Math.abs(Date.now() - tick.timeMs) < 15_000) this.markStreamLive(sub);
  }

  private markStreamLive(sub: Subscription) {
    sub.lastLiveAt = Date.now();
    if (sub.liveStatus) return;
    sub.liveStatus = true;
    sub.onLiveStatusChange?.(true);
  }

  private handleCryptoCandle(uid: string, candle: Candle) {
    const sub = this.subscriptions.get(uid);
    if (!sub || this.destroyed || (typeof document !== 'undefined' && document.hidden)) return;
    const bar: LiveBar = { time: candle.ts, open: candle.open, high: candle.high,
      low: candle.low, close: candle.close, volume: candle.volume };
    if (!Object.values(bar).every(Number.isFinite) || bar.time <= 0 || bar.close <= 0
      || bar.high < bar.low || bar.volume < 0) return;
    const seed = sub.lastBar ?? this.newestCachedBar(sub.apiSymbol, sub.resolution);
    if (bar.time < (sub.lastBarTime ?? seed?.time ?? -Infinity)) return;
    // Exchange OHLCV is authoritative for this exact pair, including volume.
    // It also seeds a newly subscribed chart without waiting for the 60s poll
    // or relying on a history cache that a reset/symbol alias may have evicted.
    sub.lastBarTime = bar.time;
    this.emit(sub, bar);
    const resolution = this.normalizeResolution(sub.resolution);
    const period = /^\d+$/.test(resolution) ? Number(resolution) * 60_000
      : ({ D: 86_400_000, W: 604_800_000, M: 2_678_400_000 } as Record<string, number>)[resolution];
    if (period && bar.time <= Date.now() && Date.now() - bar.time < period + 5_000) this.markStreamLive(sub);
  }

  private handlePulse(uid: string, bars: any[]) {
    const sub = this.subscriptions.get(uid);
    if (!sub || bars.length === 0) return;

    const lastBar = bars[bars.length - 1];
    const prevTime = sub.lastBarTime;

    // Stale or out-of-order response — never let the series move backwards.
    if (prevTime !== null && lastBar.time < prevTime) return;

    if (prevTime === null) {
      sub.lastBarTime = lastBar.time;
      this.emit(sub, lastBar);
      return;
    }

    if (lastBar.time === prevTime) {
      this.emit(sub, lastBar); // same bar, still forming
      return;
    }

    // At least one bar closed since the last poll. Re-emit from the bar we last
    // reported so its final ticks land before the new one opens.
    const startIdx = bars.findIndex((b: any) => b.time >= prevTime);

    if (startIdx === -1 || bars[startIdx].time > prevTime) {
      // Not contiguous: the window starts after the bar we last reported, so bars are
      // missing in between. Happens after a long spell with the tab backgrounded.
      const now = Date.now();
      if (sub.onResetCacheNeeded && now - sub.lastResetAt > RESET_COOLDOWN_MS) {
        sub.lastResetAt = now;
        this.evictHistoryFor(sub.apiSymbol, sub.resolution);
        sub.lastBarTime = null;   // re-seed from the refetched history
        // Dropped for the same reason: folding a live tick into a bar the chart
        // has just been told to forget would re-introduce it.
        sub.lastBar = null;
        // The library drops its own bars on a reset, so the high-water mark it
        // was guarding against no longer exists.
        this.realtimeTip.delete(this.seriesKey(sub.apiSymbol, sub.resolution));
        sub.onResetCacheNeeded(); // library re-requests with firstDataRequest: true
        return;
      }
      sub.lastBarTime = lastBar.time;
      this.emit(sub, lastBar);
      return;
    }

    for (let i = startIdx; i < bars.length; i++) this.emit(sub, bars[i]);
    sub.lastBarTime = lastBar.time;
  }

  private ensureVisibilityListener() {
    if (this.onVisibility || typeof document === 'undefined') return;
    this.onVisibility = () => {
      if (document.hidden) return;
      // Catch up immediately rather than waiting out the rest of the 60s tick.
      // Throttled, so flipping between tabs can't turn into a request burst.
      for (const uid of Array.from(this.subscriptions.keys())) this.pollSubscription(uid, true);
    };
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  private teardownVisibilityListener() {
    if (!this.onVisibility || typeof document === 'undefined') return;
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.onVisibility = null;
  }

  /**
   * @param throttled Only for polls triggered by the tab regaining focus. The
   *   scheduled poll must never be throttled: POLL_INTERVAL_MS is the interval,
   *   and gating it on a separate floor would silently stop polling altogether
   *   if that interval were ever set below the floor.
   */
  private pollSubscription(uid: string, throttled = false) {
    const sub = this.subscriptions.get(uid);
    if (!sub || this.destroyed) return;

    // Don't burn free-API quota while the tab is in the background.
    if (typeof document !== 'undefined' && document.hidden) return;
    if (throttled && Date.now() - sub.lastPollAt < MIN_REFRESH_GAP_MS) return;

    // A poll is already in flight. Let it finish rather than cancelling and
    // starting over — on a slow connection, restarting every tick would mean
    // never completing a request at all.
    if (sub.controller) return;

    sub.lastPollAt = Date.now();
    const controller = new AbortController();
    sub.controller = controller;

    // Snapped for the same reason history requests are: several viewers polling
    // the same symbol in the same minute should share one cacheable URL rather
    // than each minting a unique one.
    const to = this.snapUp(Math.floor(Date.now() / 1000));
    const from = to - sub.lookback;

    const release = () => {
      // Clear the in-flight marker, but only if it is still ours — a later poll
      // may already own the slot. Without this the guard above would latch and
      // polling would stop after the first request.
      if (sub.controller === controller) sub.controller = null;
    };

    this.fetchHistory(this.historyUrl(sub.apiSymbol, sub.resolution, from, to), controller.signal)
      .then((data) => {
        release();
        // The subscription may have been torn down (or replaced) mid-flight.
        if (this.subscriptions.get(uid) !== sub || this.destroyed) return;
        if (data?.s === 'ok' && Array.isArray(data.t) && data.t.length > 0) {
          this.handlePulse(uid, this.mapBars(data));
        }
      })
      .catch(() => { release(); /* aborted or network blip — the next tick retries */ });
  }

  subscribeBars = (
    symbolInfo: any,
    resolution: string,
    onRealtimeCallback: (bar: any) => void,
    subscriberUID: string,
    onResetCacheNeededCallback?: () => void,
    onLiveStatusChange?: (live: boolean) => void,
  ) => {
    if (this.destroyed || this.subscriptions.has(subscriberUID)) return;

    const interval = setInterval(() => this.pollSubscription(subscriberUID), POLL_INTERVAL_MS);
    const apiSymbol = symbolInfo.ticker || symbolInfo.name;

    this.subscriptions.set(subscriberUID, {
      uid: subscriberUID,
      symbolInfo,
      resolution,
      apiSymbol,
      lookback: this.lookbackSeconds(resolution),
      lastBarTime: null,
      lastBar: null,
      lastPollAt: 0,
      lastResetAt: 0,
      lastRolloverPollAt: 0,
      listener: onRealtimeCallback,
      onResetCacheNeeded: onResetCacheNeededCallback,
      controller: null,
      interval,
      // Assigned below: `subscribe` can call back synchronously, and the handler
      // looks the subscription up by uid, so the entry must exist first.
      releaseLive: () => {},
      onLiveStatusChange,
    });
    onLiveStatusChange?.(false);
    const watched = this.subscriptions.get(subscriberUID)!;
    if (onLiveStatusChange) {
      watched.liveWatchdog = setInterval(() => {
        if (watched.liveStatus && Date.now() - (watched.lastLiveAt ?? 0) >= 15_000) {
          watched.liveStatus = false;
          watched.onLiveStatusChange?.(false);
        }
      }, 5_000);
    }

    // Direct browser-based crypto streaming via TradeStore Tier 1 (immediate unbatched trades)
    let releaseCrypto: (() => void) | undefined;
    const cryptoInfo = detectCryptoVenueAndSymbol(apiSymbol);
    if (cryptoInfo.isCrypto && cryptoInfo.supportsDirectMarketData && typeof window !== 'undefined') {
      const releaseTrades = tradeStore.subscribeRawTrades(
        cryptoInfo.venue,
        cryptoInfo.symbol,
        (trade) => {
          if (this.subscriptions.get(subscriberUID) !== watched) return;
          this.handleTick(subscriberUID, {
            symbol: apiSymbol,
            price: trade.price,
            timeMs: trade.timestamp,
          });
        },
      );
      // Use the venue's candle stream as well as prints: trades can move a
      // forming close, but cannot recover its open/high/low/volume after a
      // cache reset. Native candles fill that hole and roll over independently.
      const normalized = this.normalizeResolution(resolution);
      const timeframe = /^\d+$/.test(normalized)
        ? (Number(normalized) % 60 === 0 ? `${Number(normalized) / 60}h` : `${normalized}m`)
        : ({ D: '1d', W: '1w', M: '1M' } as Record<string, string>)[normalized];
      const releaseCandles = timeframe ? cryptoMarketAdapter.subscribeCandles(
        cryptoInfo.venue, cryptoInfo.symbol, timeframe,
        (candle) => {
          if (this.subscriptions.get(subscriberUID) === watched) this.handleCryptoCandle(subscriberUID, candle);
        },
      ) : () => {};
      releaseCrypto = () => { releaseTrades(); releaseCandles(); };
    }

    // Shared across every chart on the page — see lib/live-ticks.ts. Returns a
    // no-op when the stream is not configured or the symbol has no live feed,
    // in which case this subscription is served by the poll alone, exactly as
    // it was before the stream existed.
    const release = releaseCrypto
      ? () => {}
      : liveTicks.subscribe(apiSymbol, (tick) => {
        if (this.subscriptions.get(subscriberUID) === watched) this.handleTick(subscriberUID, tick);
      });
    const sub = this.subscriptions.get(subscriberUID);
    if (sub) {
      sub.releaseLive = release;
      sub.releaseCrypto = releaseCrypto;
    } else {
      release(); // torn down mid-call; don't leak the subscription
      releaseCrypto?.();
    }

    this.ensureVisibilityListener();
  };

  unsubscribeBars = (subscriberUID: string) => {
    const sub = this.subscriptions.get(subscriberUID);
    if (!sub) return;
    clearInterval(sub.interval);
    if (sub.liveWatchdog) clearInterval(sub.liveWatchdog);
    // Delete before aborting so a late `.then` sees the identity check fail.
    this.subscriptions.delete(subscriberUID);
    sub.onLiveStatusChange?.(false);
    sub.controller?.abort();
    this.pendingBars.delete(subscriberUID);
    // Refcounted: the shared source only drops the symbol upstream once every
    // chart watching it has gone.
    sub.releaseLive();
    sub.releaseCrypto?.();
    if (this.subscriptions.size === 0) this.teardownVisibilityListener();
  };

  /**
   * Tears down everything the datafeed owns. Idempotent, because React StrictMode
   * runs mount -> cleanup -> mount in development.
   */
  destroy = () => {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.flushHandle && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.flushHandle);
    }
    this.flushHandle = 0;
    this.pendingBars.clear();
    for (const uid of Array.from(this.subscriptions.keys())) this.unsubscribeBars(uid);
    for (const release of this.prewarmLive.values()) release();
    this.prewarmLive.clear();
    this.searchController?.abort();
    this.searchController = null;
    for (const controller of this.pending) controller.abort();
    this.pending.clear();
    this.teardownVisibilityListener();
    this.seriesCache.clear();
    // The requests themselves are already aborted above; drop the promise slots
    // so a rebuilt datafeed cannot inherit a settled load from the old one.
    for (const timer of this.historyCallbacks) clearTimeout(timer);
    this.historyCallbacks.clear();
    this.pendingSeries.clear();
    this.pendingExtends.clear();
    this.realtimeTip.clear();
    this.symbolCache.clear();
  };
}
