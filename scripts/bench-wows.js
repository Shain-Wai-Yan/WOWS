/* ════════════════════════════════════════════════════════════════════════════
   WOWS chart benchmark  ·  captures a comparable before/after baseline

   WHY
     Optimisations get judged on measurements, not on how fast the app feels.
     Run this on the current build, save the JSON, then run it again after each
     change and diff. A change that doesn't move its metric isn't worth keeping.

   HOW TO RUN
     1. Load a page with a chart on it, WITH ?metrics=1 in the URL.
        (Without it the collector stays off and page milestones read null.)
     2. Let the chart finish drawing.
     3. DevTools → Console → paste this whole file → Enter.
     4. `copy(__wowsBaseline)` to put the JSON on your clipboard; save it as
        baseline.json next to the branch name you measured.

   PROTOCOL — before/after numbers are only comparable if these match:
     · Same symbol, same resolution, same window size.
     · COLD  = hard reload with "Disable cache" ticked.
       WARM  = ordinary reload, cache on.
     · Repeat the whole page load 5× and compare medians. Single runs showed
       3× outliers during development.
     · Note whether the market is open — a forming last bar changes both
       cache behaviour and bar counts.

   Read-only. It fetches your own API and reads timing data already in the page.
   ════════════════════════════════════════════════════════════════════════════ */
(async () => {
  const RUNS = 5;
  const H = (s) => console.log(`%c${s}`, 'font-size:13px;font-weight:700');
  const median = (xs) => {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b);
    return Math.round(s[Math.floor(s.length / 2)]);
  };

  H('WOWS benchmark');

  // ── 1. Page milestones ────────────────────────────────────────────────────
  const m = window.__wowsMetrics;
  if (!m) {
    console.error('__wowsMetrics is not on the page. Is lib/chart-metrics.ts imported by the chart?');
    return;
  }
  if (!m.on) {
    console.warn(
      'Metrics are OFF, so page milestones below will be null.\n' +
      'Reload this page with ?metrics=1 (or set NEXT_PUBLIC_CHART_METRICS=1) and re-run.\n' +
      'The direct API probe further down still works.',
    );
  }

  const summary = m.summary();
  H('\nPage load (ms from navigation start — includes the library bundle)');
  console.table({
    'chart mounted': { ms: summary.chart.mountMs },
    'first bars drawn': { ms: summary.chart.firstBarsMs },
    'chart ready': { ms: summary.chart.readyMs },
  });

  H('\nLibrary bundle');
  console.table({
    'bundles/library.js': {
      ms: summary.bundle.libraryMs,
      KB: summary.bundle.libraryKB,
      'from cache': summary.bundle.fromCache,
    },
    'indicator worker': { ms: null, KB: null, 'from cache': summary.bundle.workerLoaded },
  });

  H('\nHistory requests this page load');
  console.table({
    requests: { value: summary.history.requests },
    'cache hits': { value: summary.history.cacheHits },
    'cache misses': { value: summary.history.cacheMisses },
    'hit rate': { value: summary.history.hitRate },
    errors: { value: summary.history.errors },
    'bars fetched': { value: summary.history.barsFetched },
    'round-trip p50': { value: summary.history.roundTripMs?.p50 ?? null },
    'round-trip p95': { value: summary.history.roundTripMs?.p95 ?? null },
    'upstream p50': { value: summary.history.upstreamMs?.p50 ?? null },
  });

  H('\nClient-side bar cache');
  console.table({
    entries: { value: summary.series.entries },
    bars: { value: summary.series.bars },
    'approx KB': { value: summary.series.approxKB },
  });

  // ── 2. Direct API probe ───────────────────────────────────────────────────
  // Isolates the route from the chart. The two columns are the whole thesis:
  // a REPEATED url can be served from cache, a UNIQUE one never can. Today the
  // library generates a near-unique `to` on every load, so real traffic looks
  // like the "unique" column.
  const DAY = 86400;
  const probe = async (url) => {
    const t0 = performance.now();
    const res = await fetch(url);
    await res.json();
    return {
      ms: performance.now() - t0,
      cache: res.headers.get('X-Cache'),
      upstream: Number(/upstream;dur=([\d.]+)/.exec(res.headers.get('Server-Timing') || '')?.[1] ?? NaN),
    };
  };

  const fixedTo = Math.floor(Date.now() / 1000);
  const repeated = [];
  const unique = [];

  for (let i = 0; i < RUNS; i++) {
    repeated.push(await probe(
      `/api/tradingview/history?symbol=AAPL&resolution=D&from=${fixedTo - 3650 * DAY}&to=${fixedTo}`));
  }
  for (let i = 0; i < RUNS; i++) {
    // `to` shifts by a second each time, exactly as a real page load does.
    const to = fixedTo + i + 1;
    unique.push(await probe(
      `/api/tradingview/history?symbol=AAPL&resolution=D&from=${to - 3650 * DAY}&to=${to}`));
  }

  H(`\nAPI probe — 10y AAPL daily, ${RUNS} runs each`);
  console.table({
    'repeated URL (cacheable)': {
      'median ms': median(repeated.map((r) => r.ms)),
      'upstream p50': median(repeated.map((r) => r.upstream).filter(Number.isFinite)),
      hits: repeated.filter((r) => r.cache === 'HIT').length + '/' + RUNS,
    },
    'unique URL (what the chart does)': {
      'median ms': median(unique.map((r) => r.ms)),
      'upstream p50': median(unique.map((r) => r.upstream).filter(Number.isFinite)),
      hits: unique.filter((r) => r.cache === 'HIT').length + '/' + RUNS,
    },
  });

  // ── 3. Baseline JSON ──────────────────────────────────────────────────────
  const baseline = {
    capturedAt: new Date().toISOString(),
    url: location.href,
    userAgent: navigator.userAgent,
    connection: navigator.connection
      ? { effectiveType: navigator.connection.effectiveType, rtt: navigator.connection.rtt }
      : null,
    page: summary,
    probe: {
      runs: RUNS,
      repeatedUrl: {
        medianMs: median(repeated.map((r) => r.ms)),
        hits: repeated.filter((r) => r.cache === 'HIT').length,
      },
      uniqueUrl: {
        medianMs: median(unique.map((r) => r.ms)),
        hits: unique.filter((r) => r.cache === 'HIT').length,
      },
    },
  };

  window.__wowsBaseline = JSON.stringify(baseline, null, 2);
  H('\nSaved to __wowsBaseline');
  console.log('Run  copy(__wowsBaseline)  to put it on your clipboard, then save it to a file.');
  console.log('Re-run after each change and diff against it.');
})();
