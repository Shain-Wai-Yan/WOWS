/**
 * Turning a list of tickers into symbols the charting library can open.
 *
 * Pure and import-free, like `lib/symbol-logo.ts`, so the test runner can load
 * it directly.
 *
 * Two sources feed the dashboard's multi-pane grid and neither is written the
 * way the datafeed wants. Watchlist rows are stored bare and uppercased
 * (`AAPL`), which is already fine. Yahoo's screener writes crypto as `BTC-USD`,
 * which `app/api/tradingview/history/route.ts` detects only in its joined form,
 * and appends a numeric collision id when two assets claim the same ticker
 * (`HYPE32196-USD`) — those resolve to nothing at all and would open an empty
 * pane.
 */

// Relative and extensioned, like `lib/udf-datafeed.ts` and `lib/live-ticks.ts`:
// the test runner loads these modules directly and does not resolve the `../`
// alias.
import { parseCryptoSymbol } from './instruments/crypto-symbol.ts';

/** The library's own ceiling: `MultipleChartsLayoutType` tops out at eight panes. */
export const MAX_CHART_PANES = 8;

/**
 * One ticker in the datafeed's notation, or `null` when it cannot be charted.
 *
 * Crypto pairs are joined (`BTC-USD` → `BTCUSD`), matching how the rest of the
 * app addresses them. A pair whose base carried a collision id is dropped
 * rather than repaired: stripping the digits produces a ticker that looks
 * plausible and belongs to a different asset, so charting it would be worse
 * than not charting it.
 */
export function toChartSymbol(raw: string): string | null {
  const symbol = raw?.trim().toUpperCase();
  if (!symbol) return null;
  const clean = symbol.includes(':') ? symbol.split(':')[1] : symbol;
  // Symbols are interpolated into datafeed requests. Keep this aligned with
  // the server-side ticker validator instead of accepting arbitrary query text.
  if (!clean || !/^[A-Z0-9.\-=]{1,15}$/.test(clean)) return null;

  const crypto = parseCryptoSymbol(clean);
  if (!crypto) return clean;

  if (clean.includes('-')) {
    // `parseCryptoSymbol` strips Yahoo collision ids. If the raw base changed,
    // charting the repaired ticker could silently show a different asset.
    const rawBase = clean.slice(0, clean.lastIndexOf('-'));
    if (rawBase !== crypto.base) return null;
  }

  return `${crypto.base}${crypto.quote}`;
}

/** Chartable symbols from `raw`, deduped, in order, capped at the pane ceiling. */
export function toChartSymbols(raw: string[], limit = MAX_CHART_PANES): string[] {
  const seen = new Set<string>();

  for (const entry of raw) {
    const symbol = toChartSymbol(entry);
    if (symbol) seen.add(symbol);
    if (seen.size >= limit) break;
  }

  return Array.from(seen);
}
