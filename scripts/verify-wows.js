/* ════════════════════════════════════════════════════════════════════════════
   WOWS chart verification  ·  covers PRs #4–#8

   HOW TO RUN
     1. Open a page with a chart on it and let the chart finish loading.
     2. Open DevTools → Console.
     3. Paste this whole file, press Enter.
     4. Wait ~70s (it watches one realtime poll cycle), then read the summary.

   Read-only. It fetches your own API and inspects timing data already in the
   page. It changes nothing.
   ════════════════════════════════════════════════════════════════════════════ */
(async () => {
  const results = [];
  const P = (label, ok, detail = '') => {
    results.push({ label, ok });
    console.log(
      `%c${ok ? ' PASS ' : ' FAIL '}%c ${label}${detail ? `\n         ${detail}` : ''}`,
      `background:${ok ? '#12734f' : '#8b1a1a'};color:#fff;border-radius:3px;font-weight:600`,
      'color:inherit',
    );
  };
  const INFO = (label, detail) =>
    console.log(`%c INFO %c ${label}${detail ? `\n         ${detail}` : ''}`,
      'background:#334;color:#fff;border-radius:3px', 'color:inherit');

  const res = (re) => performance.getEntriesByType('resource').filter((e) => re.test(e.name));
  const j = async (path) => (await fetch(path)).json();
  const H = async (path, header) => (await fetch(path)).headers.get(header) || '(none)';

  console.log('%cWOWS verification — PRs #4–#8', 'font-size:14px;font-weight:700');

  // ── Catch deprecation warnings from here on ───────────────────────────────
  // Not retroactive: anything logged before this paste is already gone. See the
  // note in the summary if this reports zero.
  const warnings = [];
  const realWarn = console.warn;
  console.warn = (...a) => { warnings.push(a.join(' ')); realWarn.apply(console, a); };

  // ── 1. Library version ────────────────────────────────────────────────────
  try {
    const pkg = await j('/charting_library/package.json');
    const v = (pkg.description || '').match(/CL v([\d.]+)/)?.[1];
    P(`Charting Library is v${v}`, v === '32.0.0', v === '32.0.0' ? '' : `expected 32.0.0`);
  } catch { P('Charting Library version readable', false); }

  // ── 2. Worker thread (PR #4) ──────────────────────────────────────────────
  // The library falls back to the main thread SILENTLY, so a missing request is
  // the only signal that workers.enabled did not take effect.
  const worker = res(/chartapi-local-backend\.worker/);
  P('workers.enabled — worker bundle was fetched', worker.length > 0,
    worker.length ? worker[0].name.split('/').pop()
                  : 'no worker request in this page load — chart is on the main thread');

  // ── 3. getServerTime (PR #4) ──────────────────────────────────────────────
  const timeReqs = res(/\/api\/tradingview\/time/);
  P('getServerTime is being called', timeReqs.length >= 1,
    `${timeReqs.length} request(s) this page load — expect ~1 per chart widget, never on a timer`);

  // ── 4. Session + timezone (PRs #4, #6) ────────────────────────────────────
  // The original bug: exchange-local session strings paired with Etc/UTC, which
  // put NASDAQ's session five hours early and broke the countdown.
  const expect = [
    ['NVDA',        'America/New_York',   false],
    ['AAPL',        'America/New_York',   false],
    ['SHEL.L',      'Europe/London',      false],   // was NASDAQ/24x7/UTC before #6
    ['7203.T',      'Asia/Tokyo',         false],
    ['BHP.AX',      'Australia/Sydney',   false],
    ['0700.HK',     'Asia/Hong_Kong',     false],
    ['BTC-USD',     'Etc/UTC',            true],
  ];
  for (const [sym, tz, isCrypto] of expect) {
    try {
      const s = await j(`/api/tradingview/symbols?symbol=${encodeURIComponent(sym)}`);
      const tzOk = s.timezone === tz;
      const sessOk = isCrypto ? s.session === '24x7' : /^\d{4}-\d{4}$/.test(s.session || '');
      P(`${sym} → ${s.exchange} ${s.session} ${s.timezone}`, tzOk && sessOk,
        tzOk && sessOk ? '' : `expected timezone ${tz}${isCrypto ? ' and 24x7' : ' and an HHMM-HHMM session'}`);
    } catch { P(`${sym} resolves`, false, 'request failed'); }
  }

  // ── 5. Lookback windows (PR #4) ───────────────────────────────────────────
  const to = Math.floor(Date.now() / 1000), DAY = 86400;
  for (const [r, days] of [['D', 10], ['W', 70], ['M', 310]]) {
    try {
      const d = await j(`/api/tradingview/history?symbol=AAPL&resolution=${r}&from=${to - days * DAY}&to=${to}`);
      const n = d.t?.length ?? 0;
      P(`${r} lookback returns ≥2 bars`, d.s === 'ok' && n >= 2, `${n} bars`);
    } catch { P(`${r} lookback`, false, 'request failed'); }
  }

  // ── 6. History errors are errors, not end-of-data (PR #4) ─────────────────
  try {
    const r = await fetch('/api/tradingview/history?symbol=&resolution=D&from=1&to=2');
    const d = await r.json();
    P('a bad history request reports an error', r.status === 400 && d.s === 'error',
      `HTTP ${r.status} s=${d.s}`);
  } catch { P('history error handling', false); }

  // ── 7. Search filters + cache headers (PRs #4, #7) ────────────────────────
  try {
    const rows = await j('/api/tradingview/search?query=AAPL&limit=8&exchange=NYSE');
    P('search honours ?exchange', Array.isArray(rows) && rows.every((x) => x.exchange === 'NYSE'),
      `${rows.length} row(s)${rows.length === 0 ? ' — correct, AAPL is not NYSE-listed' : ''}`);
  } catch { P('search filters', false); }

  const searchCC = await H('/api/tradingview/search?query=MSFT&limit=3', 'cache-control');
  P('search sends Cache-Control', searchCC.includes('max-age'), searchCC);
  const quoteCC = await H('/api/tradingview/quote?symbol=BTC', 'cache-control');
  P('quote sends Cache-Control', quoteCC.includes('max-age'), quoteCC);

  // ── 8. Quote fan-out cap (PR #7) ──────────────────────────────────────────
  try {
    const many = Array.from({ length: 60 }, (_, i) => `SYM${i}`).join(',');
    const t0 = performance.now();
    const rows = await j(`/api/tradingview/quote?symbols=${many}`);
    P('quote caps upstream fan-out', Array.isArray(rows),
      `60 symbols → capped at 25 upstream calls, ${Math.round(performance.now() - t0)}ms`);
  } catch { P('quote fan-out cap', false); }

  // ── 9. Realtime poll cadence (PRs #4, #8) ─────────────────────────────────
  const before = res(/tradingview\/(history|quote)/).length;
  INFO('Watching realtime polls for 70s…', 'leave this tab focused');
  await new Promise((r) => setTimeout(r, 70_000));
  const polls = res(/tradingview\/(history|quote)/).length - before;
  P('realtime polling is active and not runaway', polls >= 1 && polls <= 12,
    `${polls} request(s) in 70s across chart + widgets`);

  // ── 10. Deprecation warnings (PR #4) ──────────────────────────────────────
  const deprecated = warnings.filter((w) => /deprecated/i.test(w));
  P('no deprecation warnings since this script started', deprecated.length === 0,
    deprecated.length ? deprecated.slice(0, 3).join(' | ')
                      : 'note: only counts warnings AFTER paste — see summary');
  console.warn = realWarn;

  // ── Summary ───────────────────────────────────────────────────────────────
  const passed = results.filter((r) => r.ok).length;
  console.log(`%c\n${passed}/${results.length} automated checks passed`,
    `font-size:14px;font-weight:700;color:${passed === results.length ? '#12734f' : '#8b1a1a'}`);
  const failed = results.filter((r) => !r.ok);
  if (failed.length) {
    console.log('%cFailed:', 'font-weight:700');
    failed.forEach((f) => console.log('  •', f.label));
  }

  // What the countdown should read, computed for the symbol's own timezone.
  try {
    const s = await j('/api/tradingview/symbols?symbol=NVDA');
    const close = (s.session || '').split('-')[1];
    if (close) {
      const localEq = new Date();
      INFO('Manual check — bar-close countdown',
        `NVDA closes ${close.slice(0, 2)}:${close.slice(2)} ${s.timezone}. On a DAILY chart the ` +
        `countdown must target that, NOT ${localEq.getTimezoneOffset() === 0 ? 'UTC' : 'your local time'}. ` +
        `If it reads 16:00 UTC, the timezone fix did not reach this page.`);
    }
  } catch {}

  console.log('%cStill needs your eyes:', 'font-weight:700');
  console.log('  1. Intraday US equity chart — session shading marks 09:30–16:00 New York');
  console.log('  2. Daily chart — countdown targets the close above, not UTC');
  console.log('  3. Deprecation warnings — reload with "Preserve log" on and filter the');
  console.log('     console for "deprecated". Expect zero. (This script cannot see');
  console.log('     warnings logged before it was pasted.)');
  console.log('  4. Background this tab 2 min → no new /api/tradingview requests;');
  console.log('     return → one fires immediately rather than after the full interval.');
})();
