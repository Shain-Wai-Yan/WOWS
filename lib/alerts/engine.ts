/**
 * Price-alert decision logic. Pure — no I/O, no database, no clock.
 *
 * Split out for the same reason `lib/paper-trading/engine.ts` is: the identical
 * decision runs from the every-minute cron and from any on-demand path, and a
 * rule about money that cannot be unit-tested is a rule nobody can trust.
 */

export type AlertCondition = 'above' | 'below';

export interface AlertRule {
  condition: AlertCondition;
  threshold: number;
}

/** Hard cap per user. Each active alert costs a quote lookup on every cron tick. */
export const MAX_ACTIVE_ALERTS_PER_USER = 50;

/**
 * Should this alert fire at this price?
 *
 * Inclusive on both sides: someone who asks to be told when a stock reaches
 * 250 means at 250, not strictly past it. A non-finite or non-positive price
 * never fires — a failed quote parses to NaN, and NaN comparisons are false in
 * a way that would silently look like "not yet" rather than "no data".
 */
export function shouldTrigger(rule: AlertRule, price: number): boolean {
  if (!Number.isFinite(price) || price <= 0) return false;
  if (!Number.isFinite(rule.threshold)) return false;

  return rule.condition === 'above' ? price >= rule.threshold : price <= rule.threshold;
}

/**
 * Validates a threshold coming from a user.
 *
 * Returns the parsed number, or an error string suitable for showing them.
 */
export function parseThreshold(input: unknown): { value: number } | { error: string } {
  const value = typeof input === 'number' ? input : Number(String(input ?? '').trim());

  if (!Number.isFinite(value)) return { error: 'Enter a price as a number.' };
  if (value <= 0) return { error: 'Price must be greater than zero.' };
  if (value > 1e12) return { error: 'That price is unrealistically large.' };

  return { value };
}

/**
 * Validates a ticker coming from a user.
 *
 * Matches the filter `/compare` applies to its query string, and for the same
 * reason: a symbol is not inert text here. It is interpolated into a provider
 * URL by the pricing layer and into the alert email's HTML by the mailer, so
 * anything outside this character set is either a typo or an attempt at one of
 * those two. The dot and dash are in because real tickers use them — VOD.L,
 * BTC-USD.
 *
 * Returns the normalised symbol, or an error string suitable for showing them.
 */
export function parseSymbol(input: unknown): { value: string } | { error: string } {
  const value = String(input ?? '').trim().toUpperCase();

  if (!value) return { error: 'A symbol is required.' };
  if (!/^[A-Z0-9.\-]{1,15}$/.test(value)) return { error: 'That does not look like a ticker symbol.' };

  return { value };
}

/**
 * Flags an alert that would fire the instant it is created.
 *
 * Not an error — "tell me if it drops below 300" when it is already at 290 is a
 * legitimate thing to ask for. But it fires on the next tick, which looks like
 * a bug unless the UI says so up front.
 */
export function firesImmediately(rule: AlertRule, currentPrice: number | null): boolean {
  if (currentPrice == null) return false;
  return shouldTrigger(rule, currentPrice);
}

/** Human-readable summary, e.g. "AAPL rises above $250.00". */
export function describeAlert(symbol: string, rule: AlertRule): string {
  const direction = rule.condition === 'above' ? 'rises above' : 'falls below';
  return `${symbol} ${direction} $${rule.threshold.toFixed(2)}`;
}

/**
 * Groups alerts by symbol so the caller prices each symbol once regardless of
 * how many users are watching it.
 *
 * The naive shape — fetch a quote per alert — turns 200 users watching AAPL
 * into 200 identical upstream requests every single minute against a free-tier
 * API. `docs/ARCHITECTURE.md` already names that pattern as the known scaling
 * problem in the leaderboard; no reason to add a second one.
 */
export function groupBySymbol<T extends { symbol: string }>(alerts: T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>();

  for (const alert of alerts) {
    const key = alert.symbol.toUpperCase();
    const bucket = grouped.get(key);
    if (bucket) bucket.push(alert);
    else grouped.set(key, [alert]);
  }

  return grouped;
}
