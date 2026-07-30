/**
 * Chart performance instrumentation.
 *
 * Exists so the datafeed/caching optimisations can be judged on measurements
 * rather than on how fast the app feels. Capture a baseline with this on the
 * current build, keep the numbers, then compare after each change — a change
 * that doesn't move its metric isn't worth its complexity.
 *
 * Read it in the console via `__wowsMetrics.summary()`, or grab a baseline with
 * `copy(JSON.stringify(__wowsMetrics.summary(), null, 2))`.
 *
 * Two constraints shape the design:
 *
 *   - It is imported by lib/udf-datafeed.ts, which the test suite loads under
 *     Node's strip-only TypeScript mode. So: no DOM access at module scope, and
 *     nothing Node has to transpile (no enums, no parameter properties).
 *   - Counters are module-level, not per-datafeed. A datafeed is destroyed and
 *     rebuilt on every theme change and twice per mount under StrictMode;
 *     per-instance counters would report a fraction of the real traffic.
 */

/** Ring-buffer cap per sample series, so a long session can't grow unbounded. */
const MAX_SAMPLES = 500;

/** Rough bytes per cached bar: 6 numbers + object overhead. */
const BYTES_PER_BAR = 48;

export type CacheOutcome = 'HIT' | 'MISS' | 'unknown';

interface HistoryStats {
  requests: number;
  cacheHits: number;
  cacheMisses: number;
  errors: number;
  /** Round-trip as seen by the browser, ms. */
  durations: number[];
  /**
   * Upstream provider time from the route's Server-Timing header, ms.
   *
   * On a CDN hit this is the replayed value from whenever the response was
   * first fetched, not what this request cost — it measures what a miss costs,
   * which is what the caching work is trying to avoid.
   */
  upstreamMs: number[];
  bars: number;
}

interface ChartStats {
  /** All timings are from navigation start, so they include bundle download. */
  mountMs: number | null;
  readyMs: number | null;
  firstBarsMs: number | null;
}

interface SeriesStats {
  entries: number;
  bars: number;
  approxBytes: number;
}

interface BundleStats {
  libraryMs: number | null;
  libraryKB: number | null;
  /** transferSize 0 with a real body means it came from the HTTP cache. */
  fromCache: boolean | null;
  workerLoaded: boolean;
}

const history: HistoryStats = {
  requests: 0, cacheHits: 0, cacheMisses: 0, errors: 0,
  durations: [], upstreamMs: [], bars: 0,
};
const chart: ChartStats = { mountMs: null, readyMs: null, firstBarsMs: null };
const series: SeriesStats = { entries: 0, bars: 0, approxBytes: 0 };

let enabled: boolean | null = null;

function resolveEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (process.env.NEXT_PUBLIC_CHART_METRICS === '1') return true;
  try {
    return new URLSearchParams(window.location.search).has('metrics');
  } catch {
    return false;
  }
}

/** Lazy so module import order can't decide this, and so Node never touches `window`. */
function isOn(): boolean {
  if (enabled === null) enabled = resolveEnabled();
  return enabled;
}

function push(arr: number[], value: number) {
  arr.push(value);
  if (arr.length > MAX_SAMPLES) arr.shift();
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

function stats(samples: number[]) {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    n: sorted.length,
    p50: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    min: Math.round(sorted[0]),
    max: Math.round(sorted[sorted.length - 1]),
  };
}

/**
 * `upstream;dur=412` out of a Server-Timing header.
 * Returns null when the header is absent — e.g. on a CDN hit that never reached
 * the route, which is itself the interesting signal.
 */
export function parseUpstreamMs(serverTiming: string | null): number | null {
  if (!serverTiming) return null;
  const m = /(?:^|,)\s*upstream\s*;\s*dur\s*=\s*([\d.]+)/.exec(serverTiming);
  if (!m) return null;
  const value = Number(m[1]);
  return Number.isFinite(value) ? value : null;
}

/**
 * Whether a history response was served from a cache, reading the CDN first.
 *
 * `X-Cache` is set by the route and reports its own in-memory cache. Vercel's
 * edge replays a cached response *with its original headers*, so a request the
 * CDN answered without touching the route still carries the `X-Cache: MISS`
 * from whenever it was first fetched. Reading only that header reports a ~0%
 * hit rate in production even when the edge is serving everything — the exact
 * opposite of the truth, and enough to make a working change look like a
 * failure.
 *
 * `x-vercel-cache` is the authority when present; `X-Cache` covers local dev,
 * where there is no CDN.
 */
export function readCacheOutcome(get: (name: string) => string | null): CacheOutcome {
  const edge = get('x-vercel-cache');
  if (edge) return /^(HIT|STALE|REVALIDATED)$/i.test(edge) ? 'HIT' : 'MISS';
  const origin = get('X-Cache');
  if (origin) return origin.toUpperCase() === 'HIT' ? 'HIT' : 'MISS';
  return 'unknown';
}

function resourceEntries(pattern: RegExp): PerformanceResourceTiming[] {
  if (typeof performance === 'undefined' || !performance.getEntriesByType) return [];
  return (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
    .filter((e) => pattern.test(e.name));
}

/** Computed on read rather than tracked, since the browser already records it. */
function bundleStats(): BundleStats {
  const lib = resourceEntries(/charting_library\/bundles\/library\.[a-f0-9]+\.js$/)[0];
  return {
    libraryMs: lib ? Math.round(lib.duration) : null,
    libraryKB: lib ? Math.round((lib.decodedBodySize || 0) / 1024) : null,
    fromCache: lib ? lib.transferSize === 0 && (lib.decodedBodySize || 0) > 0 : null,
    workerLoaded: resourceEntries(/chartapi-local-backend\.worker/).length > 0,
  };
}

export const chartMetrics = {
  /** Turn collection on mid-session from the console, without a reload. */
  enable() { enabled = true; },
  disable() { enabled = false; },
  get on() { return isOn(); },

  recordHistory(sample: {
    ms: number;
    cache?: CacheOutcome;
    serverTiming?: string | null;
    bars?: number;
  }) {
    if (!isOn()) return;
    history.requests++;
    push(history.durations, sample.ms);
    if (sample.cache === 'HIT') history.cacheHits++;
    else if (sample.cache === 'MISS') history.cacheMisses++;
    const upstream = parseUpstreamMs(sample.serverTiming ?? null);
    if (upstream !== null) push(history.upstreamMs, upstream);
    if (sample.bars) history.bars += sample.bars;
  },

  recordHistoryError() {
    if (!isOn()) return;
    history.requests++;
    history.errors++;
  },

  /** Only the first call wins — these are once-per-page milestones. */
  markChartMount() { if (isOn() && chart.mountMs === null) chart.mountMs = Math.round(performance.now()); },
  markChartReady() { if (isOn() && chart.readyMs === null) chart.readyMs = Math.round(performance.now()); },
  markFirstBars() { if (isOn() && chart.firstBarsMs === null) chart.firstBarsMs = Math.round(performance.now()); },

  /** Bounds the memory cost of client-side bar caching. */
  setSeries(entries: number, bars: number) {
    if (!isOn()) return;
    series.entries = entries;
    series.bars = bars;
    series.approxBytes = bars * BYTES_PER_BAR;
  },

  summary() {
    return {
      enabled: isOn(),
      history: {
        requests: history.requests,
        cacheHits: history.cacheHits,
        cacheMisses: history.cacheMisses,
        errors: history.errors,
        hitRate: history.requests > 0
          ? +(history.cacheHits / history.requests).toFixed(3)
          : null,
        barsFetched: history.bars,
        roundTripMs: stats(history.durations),
        upstreamMs: stats(history.upstreamMs),
      },
      chart: { ...chart },
      series: { ...series, approxKB: Math.round(series.approxBytes / 1024) },
      bundle: bundleStats(),
    };
  },

  /** Fresh page-load numbers without a reload, for repeated runs of one protocol. */
  reset() {
    history.requests = 0; history.cacheHits = 0; history.cacheMisses = 0; history.errors = 0;
    history.durations.length = 0; history.upstreamMs.length = 0; history.bars = 0;
    chart.mountMs = null; chart.readyMs = null; chart.firstBarsMs = null;
    series.entries = 0; series.bars = 0; series.approxBytes = 0;
  },
};

if (typeof window !== 'undefined') {
  (window as unknown as { __wowsMetrics: typeof chartMetrics }).__wowsMetrics = chartMetrics;
}
