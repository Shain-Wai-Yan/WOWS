/**
 * Pure price/percent-change math for live-ticking the watchlist.
 *
 * Import-free, like lib/watchlist/format.ts, so it is directly testable under
 * `npm test`'s bare Node runner.
 *
 * A live tick only ever carries a bare price — the same limitation that keeps
 * lib/paper-trading/pricing.ts's `getQuotesForSymbols` off the live-cache fast
 * path entirely, because it has no session reference to compute a % change
 * against. The watchlist is different: its initial server-rendered snapshot
 * already carries both `currentPrice` and `changePercent` from Yahoo, and
 * those two numbers *algebraically imply* the session's previous close
 * (`previousClose = currentPrice / (1 + changePercent/100)`) — so a row can
 * derive that anchor once, up front, and then compute a correct, live
 * `changePercent` from every later tick's bare price, not just a live price
 * with a stale percentage sitting next to it.
 */

export interface PriceState {
  currentPrice: number;
  changePercent: number;
}

/**
 * The previous-close a row's initial (`currentPrice`, `changePercent`)
 * snapshot implies, or null if it cannot be derived. A row with no anchor
 * simply never applies live ticks — it keeps showing its last known values,
 * exactly as it did before this feature existed.
 */
export function derivePreviousClose(snapshot: { currentPrice?: number; changePercent?: number }): number | null {
  const { currentPrice, changePercent } = snapshot;
  if (typeof currentPrice !== 'number' || !Number.isFinite(currentPrice) || currentPrice <= 0) return null;
  if (typeof changePercent !== 'number' || !Number.isFinite(changePercent)) return null;

  const divisor = 1 + changePercent / 100;
  // A reported change of -100% or worse is not real market data — guard
  // rather than divide into a zero or negative "previous close."
  if (divisor <= 0) return null;
  return currentPrice / divisor;
}

/** A live tick's price, folded against a row's `previousClose` anchor. */
export function applyLiveTick(previousClose: number, price: number): PriceState {
  return {
    currentPrice: price,
    changePercent: ((price - previousClose) / previousClose) * 100,
  };
}

export function quoteRange(price: number, low?: number, high?: number) {
  if (low == null || high == null || !Number.isFinite(low) || !Number.isFinite(high) || low <= 0 || high < low) return null;
  const inRange = Number.isFinite(price) && price >= low && price <= high;
  const position = inRange ? (low === high ? 50 : (price - low) / (high - low) * 100) : null;
  return { low, high, position };
}

/**
 * Matches `lib/actions/watchlist.actions.ts`'s server-side formatting exactly,
 * so a row updated by a live tick is indistinguishable in style from one that
 * just loaded from the server.
 */
export function formatPrice(currentPrice: number, currency?: string): string {
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return 'N/A';
  const amount = currentPrice.toFixed(2);
  return currency && currency !== 'USD' ? `${amount} ${currency}` : `$${amount}`;
}

export function formatChange(changePercent: number): string {
  return changePercent !== 0 ? `${changePercent > 0 ? '+' : ''}${changePercent.toFixed(2)}%` : 'N/A';
}

export type FlashDirection = 'up' | 'down' | null;

/**
 * Which way to flash a row given its previous and new price — thinkorswim's
 * "Quote Trend" pattern: a brief directional pulse on the row that just
 * ticked, not a persistent recoloring. `null` when the price did not
 * meaningfully change (a duplicate tick, or a fold that landed on the same
 * cent), so a flash never fires for a non-event.
 */
export function flashDirection(previousPrice: number, newPrice: number): FlashDirection {
  if (newPrice > previousPrice) return 'up';
  if (newPrice < previousPrice) return 'down';
  return null;
}
