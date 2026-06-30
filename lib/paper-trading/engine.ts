/**
 * Pure paper-trading math engine — no I/O, no DB, no network.
 *
 * Everything here is deterministic and unit-testable: order fills, average-cost
 * basis, sign-aware realized/unrealized P&L, account valuation, buying power and
 * margin (Reg-T style). Server actions and the Inngest engine call these.
 */

// ── Types ────────────────────────────────────────────────────────────────────
export type AssetType = 'stock' | 'crypto';
export type OrderSide = 'buy' | 'sell';
export type OrderType = 'market' | 'limit' | 'stop';
export type TimeInForce = 'day' | 'gtc';

/** A plain position snapshot (signed quantity: negative = short). */
export interface PositionState {
  symbol: string;
  assetType: AssetType;
  quantity: number; // signed, may be fractional
  avgCost: number; // average entry price of the *open* position
}

export interface FillResult {
  newCash: number;
  /** Updated position, or null when the position is fully closed. */
  newPosition: PositionState | null;
  realizedPnl: number;
}

// ── Constants ──────────────────────────────────────────────────────────────
export const STARTING_CASH = 100_000;
export const INITIAL_MARGIN = 0.5; // 50% — Reg-T initial requirement
export const MAINTENANCE_MARGIN = 0.25; // 25% — maintenance requirement
export const COMMISSION = 1; // $ per filled order
export const SLIPPAGE_BPS = 5; // 5 basis points (0.05%) adverse slippage

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// ── Fill pricing ─────────────────────────────────────────────────────────────
/**
 * Price a fill. Market orders take the live price plus adverse slippage (buys
 * pay up, sells receive less). Limit/stop orders fill at their trigger price,
 * also with adverse slippage so it's never unrealistically favourable.
 */
export function computeFillPrice(
  side: OrderSide,
  type: OrderType,
  livePrice: number,
  limitPrice?: number,
  stopPrice?: number,
): number {
  let base = livePrice;
  if (type === 'limit' && limitPrice != null) base = limitPrice;
  if (type === 'stop' && stopPrice != null) base = livePrice; // stop becomes a market order once triggered
  const slip = (SLIPPAGE_BPS / 10_000) * base;
  return round2(side === 'buy' ? base + slip : base - slip);
}

// ── Applying a fill to (cash, position) ───────────────────────────────────────
/**
 * Apply a filled trade to an account's cash + one position. Handles increasing,
 * reducing, closing and flipping (long↔short) with correct average-cost basis
 * and sign-aware realized P&L.
 *
 * @param signedDelta  +qty for buy, −qty for sell (qty > 0)
 */
export function applyFill(
  cash: number,
  position: PositionState | null,
  symbol: string,
  assetType: AssetType,
  signedDelta: number,
  fillPrice: number,
  commission: number = COMMISSION,
): FillResult {
  const oldQty = position?.quantity ?? 0;
  const oldAvg = position?.avgCost ?? 0;
  const newQty = oldQty + signedDelta;

  // Cash flow: buying spends cash, selling/shorting receives cash. Commission always paid.
  const newCash = round2(cash - signedDelta * fillPrice - commission);

  let realizedPnl = 0;
  let resultAvg = oldAvg;

  const increasing = oldQty === 0 || Math.sign(signedDelta) === Math.sign(oldQty);

  if (increasing) {
    // Weighted-average the entry price; nothing realized.
    const absOld = Math.abs(oldQty);
    const absAdd = Math.abs(signedDelta);
    resultAvg = absOld + absAdd === 0 ? fillPrice : (absOld * oldAvg + absAdd * fillPrice) / (absOld + absAdd);
  } else {
    // Reducing / closing / flipping: realize P&L on the closed quantity.
    const closedQty = Math.min(Math.abs(signedDelta), Math.abs(oldQty));
    realizedPnl =
      oldQty > 0
        ? (fillPrice - oldAvg) * closedQty // closing a long
        : (oldAvg - fillPrice) * closedQty; // closing a short
    realizedPnl = round2(realizedPnl);

    if (Math.abs(signedDelta) > Math.abs(oldQty)) {
      // Flipped through zero — remainder opens a new position at the fill price.
      resultAvg = fillPrice;
    } else {
      // Partial/full close — average cost of the remainder is unchanged.
      resultAvg = oldAvg;
    }
  }

  if (Math.abs(newQty) < 1e-9) {
    return { newCash, newPosition: null, realizedPnl };
  }

  return {
    newCash,
    newPosition: { symbol, assetType, quantity: newQty, avgCost: round2(resultAvg) },
    realizedPnl,
  };
}

// ── Valuation, buying power & margin ─────────────────────────────────────────
export interface ValuedPosition extends PositionState {
  price: number;
  marketValue: number; // signed (negative for shorts)
  unrealizedPnl: number;
  unrealizedPnlPercent: number;
  dayChangePercent: number; // today's % move of the instrument
  portfolioWeight: number; // |market value| as % of gross exposure
}

export interface PortfolioValuation {
  cash: number;
  startingCash: number;
  longMarketValue: number;
  shortMarketValue: number; // positive magnitude of short liability
  grossExposure: number;
  equity: number; // net liquidation value
  buyingPower: number;
  maintenanceRequirement: number;
  marginCall: boolean;
  totalUnrealizedPnl: number;
  totalReturnPercent: number;
  positions: ValuedPosition[];
}

/** Value an account given current prices (`prices[symbol]`). Missing prices fall back to avgCost. */
export function valuePortfolio(
  cash: number,
  startingCash: number,
  positions: PositionState[],
  prices: Record<string, number>,
  dayChange: Record<string, number> = {},
): PortfolioValuation {
  let longMarketValue = 0;
  let shortMarketValue = 0;
  let totalUnrealizedPnl = 0;

  const raw = positions.map((p) => {
    const price = prices[p.symbol] ?? p.avgCost;
    const marketValue = p.quantity * price; // signed
    const unrealizedPnl = (price - p.avgCost) * p.quantity; // sign-aware
    const costBasis = Math.abs(p.quantity) * p.avgCost;
    const unrealizedPnlPercent = costBasis > 0 ? (unrealizedPnl / costBasis) * 100 : 0;

    if (p.quantity > 0) longMarketValue += marketValue;
    else shortMarketValue += Math.abs(marketValue);
    totalUnrealizedPnl += unrealizedPnl;

    return { p, price, marketValue, unrealizedPnl, unrealizedPnlPercent };
  });

  const grossExposure = longMarketValue + shortMarketValue;

  const valued: ValuedPosition[] = raw.map(({ p, price, marketValue, unrealizedPnl, unrealizedPnlPercent }) => ({
    ...p,
    price: round2(price),
    marketValue: round2(marketValue),
    unrealizedPnl: round2(unrealizedPnl),
    unrealizedPnlPercent: round2(unrealizedPnlPercent),
    dayChangePercent: round2(dayChange[p.symbol] ?? 0),
    portfolioWeight: grossExposure > 0 ? round2((Math.abs(marketValue) / grossExposure) * 100) : 0,
  }));

  const equity = cash + longMarketValue - shortMarketValue;
  // 50% initial margin → buying power = 2 × equity − current gross exposure.
  const buyingPower = Math.max(0, 2 * equity - grossExposure);
  const maintenanceRequirement = MAINTENANCE_MARGIN * grossExposure;
  const marginCall = grossExposure > 0 && equity < maintenanceRequirement;
  const totalReturnPercent = startingCash > 0 ? ((equity - startingCash) / startingCash) * 100 : 0;

  return {
    cash: round2(cash),
    startingCash,
    longMarketValue: round2(longMarketValue),
    shortMarketValue: round2(shortMarketValue),
    grossExposure: round2(grossExposure),
    equity: round2(equity),
    buyingPower: round2(buyingPower),
    maintenanceRequirement: round2(maintenanceRequirement),
    marginCall,
    totalUnrealizedPnl: round2(totalUnrealizedPnl),
    totalReturnPercent: round2(totalReturnPercent),
    positions: valued,
  };
}

// ── Order validation & triggers ──────────────────────────────────────────────
/** Notional cash impact a new order would consume against buying power. */
export function orderNotional(quantity: number, price: number): number {
  return Math.abs(quantity) * price;
}

/**
 * Whether a new order is permitted given current buying power. Reducing or
 * closing an existing position never consumes buying power (it frees it).
 */
export function canAfford(
  side: OrderSide,
  quantity: number,
  price: number,
  buyingPower: number,
  existingQty: number,
): { ok: boolean; reason?: string } {
  if (quantity <= 0) return { ok: false, reason: 'Quantity must be positive' };
  const signedDelta = side === 'buy' ? quantity : -quantity;
  const isReducing = existingQty !== 0 && Math.sign(signedDelta) !== Math.sign(existingQty);
  // Only the portion that increases/opens exposure needs buying power. Pure
  // reductions/closes never require buying power (and the tiny commission must
  // not block closing a position even when fully margined).
  const openingQty = isReducing ? Math.max(0, Math.abs(signedDelta) - Math.abs(existingQty)) : Math.abs(signedDelta);
  if (openingQty <= 0) return { ok: true };
  const needed = openingQty * price + COMMISSION;
  if (needed > buyingPower + 1e-6) {
    return { ok: false, reason: 'Insufficient buying power' };
  }
  return { ok: true };
}

// ── Trade statistics ─────────────────────────────────────────────────────────
export interface TradeStats {
  realizedTotal: number;
  winRate: number; // % of closing trades that were profitable
  wins: number;
  losses: number;
  tradeCount: number;
  bestTrade: number;
  worstTrade: number;
}

/** Summarise realized performance from a trade history. Closing trades are those with non-zero realized P&L. */
export function computeStats(trades: { realizedPnl: number }[]): TradeStats {
  let realizedTotal = 0;
  let wins = 0;
  let losses = 0;
  let bestTrade = 0;
  let worstTrade = 0;

  for (const t of trades) {
    const pnl = t.realizedPnl || 0;
    realizedTotal += pnl;
    if (pnl > 0) wins++;
    else if (pnl < 0) losses++;
    if (pnl > bestTrade) bestTrade = pnl;
    if (pnl < worstTrade) worstTrade = pnl;
  }

  const closes = wins + losses;
  return {
    realizedTotal: round2(realizedTotal),
    winRate: closes > 0 ? round2((wins / closes) * 100) : 0,
    wins,
    losses,
    tradeCount: trades.length,
    bestTrade: round2(bestTrade),
    worstTrade: round2(worstTrade),
  };
}

/** Does a resting limit/stop order trigger at the given live price? */
export function shouldFill(
  type: OrderType,
  side: OrderSide,
  livePrice: number,
  limitPrice?: number,
  stopPrice?: number,
): boolean {
  if (type === 'market') return true;
  if (type === 'limit' && limitPrice != null) {
    return side === 'buy' ? livePrice <= limitPrice : livePrice >= limitPrice;
  }
  if (type === 'stop' && stopPrice != null) {
    // Stop triggers when price moves through the stop in the order's direction.
    return side === 'buy' ? livePrice >= stopPrice : livePrice <= stopPrice;
  }
  return false;
}
