/**
 * Determines how long until a paper-trading account needs to be swept again.
 *
 * Returns a delay in milliseconds, or null when no further work is needed
 * (e.g. market closed with no open orders — the session watcher will re-queue
 * at open). The worker uses this after every successful sweep to schedule the
 * account's next processing slot without immediately re-queuing it.
 *
 * This is a pure function — no DB access, no side effects — so it can be
 * unit-tested without mocking anything.
 */
import { exchangeForSymbol, getMarketStatus } from '../../lib/exchange-metadata.ts';

export type MarginRisk = 'high' | 'normal';

/**
 * nextCheckDelay — the single source of truth for per-account scheduling.
 *
 * @param hasOrders  true if the account has at least one open resting order
 * @param positions  the account's current positions (symbol is used for stock sessions)
 * @param marginRisk 'high' if the account is approaching or below maintenance margin
 * @returns milliseconds until next check, or null if no work is needed
 */
export function nextCheckDelay(
  hasOrders: boolean,
  positions: { assetType: string; symbol?: string }[],
  marginRisk: MarginRisk,
): number | null {
  // Near-liquidation: check every 5 seconds regardless of session
  if (marginRisk === 'high') return 5_000;

  // Open resting order: price can trigger at any time (crypto 24/7, stocks during session)
  if (hasOrders) return 60_000;

  // No orders — only positions left. Check if anything requires monitoring.
  if (positions.length === 0) return null;

  const hasCrypto = positions.some(p => p.assetType === 'crypto');
  const hasStock  = positions.some(p => p.assetType !== 'crypto');

  // Crypto trades 24/7 — always needs periodic margin + equity snapshot
  if (hasCrypto) return 180_000;

  // Stock-only positions are meaningful whenever at least one listing venue is
  // open. Using NYSE for every symbol left Tokyo/Frankfurt/London positions
  // idle during their actual sessions.
  const hasOpenStockExchange = positions.some((p) =>
    p.assetType !== 'crypto' && (getMarketStatus(exchangeForSymbol(p.symbol, p.assetType))?.isOpen ?? false),
  );
  if (hasStock && hasOpenStockExchange) return 180_000;

  // Stock position, market closed, no orders → go idle.
  // The session watcher in paper-trading-worker will re-queue at market open.
  return null;
}
