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

import { chartMetrics } from './chart-metrics.ts';

const MAX_HISTORY_CACHE_ENTRIES = 60;
/** Gentle on free APIs. The library's own default is 10s. */
const POLL_INTERVAL_MS = 60_000;
/** Floor between polls, so tab-flipping can't spam the upstream provider. */
const MIN_REFRESH_GAP_MS = 30_000;
/** A cache reset refetches all history — rate-limit it hard. */
const RESET_COOLDOWN_MS = 5 * 60_000;

const DAY_SECONDS = 24 * 3600;

interface Subscription {
  symbolInfo: any;
  resolution: string;
  apiSymbol: string;
  lookback: number;
  /** Time (ms) of the most recent bar handed to the listener. */
  lastBarTime: number | null;
  lastPollAt: number;
  lastResetAt: number;
  listener: (bar: any) => void;
  onResetCacheNeeded?: () => void;
  controller: AbortController | null;
  interval: ReturnType<typeof setInterval>;
}

export class UDFDatafeed {
  private baseUrl: string;
  private symbolCache: Map<string, any> = new Map();
  private historyCache: Map<string, any[]> = new Map();
  private subscriptions: Map<string, Subscription> = new Map();

  private destroyed = false;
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
    return out;
  }

  /** Bounded LRU. Map preserves insertion order, so the first key is the oldest. */
  private cacheHistory(key: string, bars: any[]) {
    if (this.historyCache.has(key)) this.historyCache.delete(key);
    this.historyCache.set(key, bars);
    while (this.historyCache.size > MAX_HISTORY_CACHE_ENTRIES) {
      const oldest = this.historyCache.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      this.historyCache.delete(oldest);
    }
    this.reportCacheSize();
  }

  /** Guarded on `.on` because the bar tally walks every cache entry. */
  private reportCacheSize() {
    if (!chartMetrics.on) return;
    let bars = 0;
    for (const entry of this.historyCache.values()) bars += entry.length;
    chartMetrics.setSeries(this.historyCache.size, bars);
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
      const res = await fetch(url, { signal });
      const data = await res.json();
      if (measuring) {
        chartMetrics.recordHistory({
          ms: performance.now() - started,
          cache: res.headers?.get('X-Cache') === 'HIT' ? 'HIT' : 'MISS',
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
    const prefix = `${apiSymbol}-${resolution}-`;
    for (const key of Array.from(this.historyCache.keys())) {
      if (key.startsWith(prefix)) this.historyCache.delete(key);
    }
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

  onReady = (callback: (config: any) => void) => {
    const signal = this.newSignal();
    fetch(`${this.baseUrl}/config`, { signal })
      .then((res) => res.json())
      .then((config) => { this.settle(signal); callback(config); })
      .catch(() => {
        this.settle(signal);
        if (this.destroyed) return;
        callback({
          supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
          supports_search: true,
          supports_group_request: false,
          supports_marks: false,
          supports_time: true,
          exchanges: [],
        });
      });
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

  resolveSymbol = (symbolName: string, onSymbolResolvedCallback: (symbolInfo: any) => void, onResolveErrorCallback: (reason: string) => void) => {
    const decodedSymbol = decodeURIComponent(symbolName);

    if (this.symbolCache.has(decodedSymbol)) {
      return onSymbolResolvedCallback(this.symbolCache.get(decodedSymbol));
    }

    const signal = this.newSignal();
    fetch(`${this.baseUrl}/symbols?symbol=${encodeURIComponent(decodedSymbol)}`, { signal })
      .then((res) => res.json())
      .then((symbolInfo) => {
        this.settle(signal);
        if (this.destroyed) return;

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
          ...(symbolInfo.logo
            ? { logo_urls: [`/api/logo?u=${encodeURIComponent(symbolInfo.logo)}`] as [string] }
            : {}),
        };
        this.symbolCache.set(decodedSymbol, info);
        onSymbolResolvedCallback(info);
      })
      .catch(() => {
        this.settle(signal);
        if (!this.destroyed) onResolveErrorCallback('Symbol not found');
      });
  };

  getBars = (symbolInfo: any, resolution: string, periodParams: any, onHistoryCallback: (bars: any[], meta: any) => void, onErrorCallback: (reason: string) => void) => {
    const { from, to, firstDataRequest } = periodParams;
    const apiSymbol = symbolInfo.ticker || symbolInfo.name;
    const cacheKey = `${apiSymbol}-${resolution}-${from}-${to}`;

    if (this.historyCache.has(cacheKey) && !firstDataRequest) {
      const cachedBars = this.historyCache.get(cacheKey)!;
      this.cacheHistory(cacheKey, cachedBars); // refresh LRU position
      chartMetrics.markFirstBars();
      return onHistoryCallback(cachedBars, { noData: cachedBars.length === 0 });
    }

    const signal = this.newSignal();
    this.fetchHistory(this.historyUrl(apiSymbol, resolution, from, to), signal)
      .then((data) => {
        this.settle(signal);
        if (this.destroyed) return;
        chartMetrics.markFirstBars();

        if (data?.s === 'ok' && Array.isArray(data.t)) {
          const bars = this.mapBars(data);
          this.cacheHistory(cacheKey, bars);
          onHistoryCallback(bars, { noData: bars.length === 0 });
        } else if (data?.s === 'no_data') {
          onHistoryCallback([], {
            noData: true,
            ...(data.nextTime ? { nextTime: data.nextTime } : {}),
          });
        } else {
          // Previously this fell through to `noData: true`, which makes the library
          // mark end-of-data and permanently stop paging that range on a transient error.
          onErrorCallback(data?.errmsg || 'history request failed');
        }
      })
      .catch((e) => {
        this.settle(signal);
        if (!this.destroyed && e?.name !== 'AbortError') onErrorCallback(e?.message || 'history request failed');
      });
  };

  /**
   * Called once per chart session; the library keeps the result as a fixed clock
   * offset. Deliberately never invokes the callback on failure — the library then
   * keeps offset 0 (local clock), which is a safer fallback than a bogus value.
   */
  getServerTime = (callback: (serverTime: number) => void) => {
    const signal = this.newSignal();
    fetch(`${this.baseUrl}/time`, { signal })
      .then((res) => res.text())
      .then((text) => {
        this.settle(signal);
        if (this.destroyed) return;
        const seconds = parseInt(text, 10);
        if (Number.isFinite(seconds) && seconds > 0) callback(seconds);
      })
      .catch(() => this.settle(signal));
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
  private handlePulse(uid: string, bars: any[]) {
    const sub = this.subscriptions.get(uid);
    if (!sub || bars.length === 0) return;

    const lastBar = bars[bars.length - 1];
    const prevTime = sub.lastBarTime;

    // Stale or out-of-order response — never let the series move backwards.
    if (prevTime !== null && lastBar.time < prevTime) return;

    if (prevTime === null) {
      sub.lastBarTime = lastBar.time;
      sub.listener(lastBar);
      return;
    }

    if (lastBar.time === prevTime) {
      sub.listener(lastBar); // same bar, still forming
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
        sub.onResetCacheNeeded(); // library re-requests with firstDataRequest: true
        return;
      }
      sub.lastBarTime = lastBar.time;
      sub.listener(lastBar);
      return;
    }

    for (let i = startIdx; i < bars.length; i++) sub.listener(bars[i]);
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

    const to = Math.floor(Date.now() / 1000);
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
  ) => {
    if (this.destroyed || this.subscriptions.has(subscriberUID)) return;

    const interval = setInterval(() => this.pollSubscription(subscriberUID), POLL_INTERVAL_MS);

    this.subscriptions.set(subscriberUID, {
      symbolInfo,
      resolution,
      apiSymbol: symbolInfo.ticker || symbolInfo.name,
      lookback: this.lookbackSeconds(resolution),
      lastBarTime: null,
      lastPollAt: 0,
      lastResetAt: 0,
      listener: onRealtimeCallback,
      onResetCacheNeeded: onResetCacheNeededCallback,
      controller: null,
      interval,
    });

    this.ensureVisibilityListener();
  };

  unsubscribeBars = (subscriberUID: string) => {
    const sub = this.subscriptions.get(subscriberUID);
    if (!sub) return;
    clearInterval(sub.interval);
    // Delete before aborting so a late `.then` sees the identity check fail.
    this.subscriptions.delete(subscriberUID);
    sub.controller?.abort();
    if (this.subscriptions.size === 0) this.teardownVisibilityListener();
  };

  /**
   * Tears down everything the datafeed owns. Idempotent, because React StrictMode
   * runs mount -> cleanup -> mount in development.
   */
  destroy = () => {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const uid of Array.from(this.subscriptions.keys())) this.unsubscribeBars(uid);
    this.searchController?.abort();
    this.searchController = null;
    for (const controller of this.pending) controller.abort();
    this.pending.clear();
    this.teardownVisibilityListener();
    this.historyCache.clear();
    this.symbolCache.clear();
  };
}
