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
  /** Symbols valued using avgCost because no current quote was available. */
  missingPrices: string[];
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
  const missingPrices: string[] = [];

  const raw = positions.map((p) => {
    const suppliedPrice = prices[p.symbol];
    const hasUsablePrice =
      typeof suppliedPrice === 'number' && Number.isFinite(suppliedPrice) && suppliedPrice > 0;
    const price = hasUsablePrice ? suppliedPrice : p.avgCost;
    if (!hasUsablePrice) {
      missingPrices.push(p.symbol);
    }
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
    missingPrices: [...new Set(missingPrices)],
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
  /** Sum of realized P&L, before commission. */
  realizedTotal: number;
  /** `realizedTotal` less every commission paid. The honest number. */
  netRealizedTotal: number;
  totalCommission: number;
  winRate: number; // % of closing trades that were profitable
  wins: number;
  losses: number;
  tradeCount: number;
  /**
   * `null` rather than 0 when there are no closing trades.
   *
   * These were seeded at 0, which is not a neutral starting value: an account
   * whose every trade lost money reported `bestTrade: 0`, and the UI's falsy
   * check rendered that as "—". A trader who has only ever lost has a
   * least-bad trade, and it is worth seeing.
   */
  bestTrade: number | null;
  worstTrade: number | null;
  /** Sum of winning trades. */
  grossProfit: number;
  /** Sum of losing trades, as a positive magnitude. */
  grossLoss: number;
  /**
   * `grossProfit / grossLoss`. `null` when nothing has lost yet — deliberately
   * not `Infinity`, which does not survive JSON and would arrive at the client
   * as an untyped `null` anyway. The UI renders this case as ∞.
   */
  profitFactor: number | null;
  avgWin: number;
  /** Average losing trade, as a positive magnitude. */
  avgLoss: number;
  /** Mean realized P&L per closing trade — what one trade is worth on average. */
  expectancy: number;
}

/**
 * Summarise realized performance from a trade history.
 *
 * A closing trade is one with non-zero realized P&L; an opening fill realizes
 * nothing and is counted in `tradeCount` but in neither the win nor the loss
 * column. That distinction is why commission is reported separately rather than
 * netted into each trade's `realizedPnl` — every opening fill pays commission
 * and realizes zero, so netting would make every position you have ever opened
 * count as a losing trade and destroy the win rate.
 */
export function computeStats(trades: { realizedPnl: number; commission?: number }[]): TradeStats {
  let realizedTotal = 0;
  let totalCommission = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let wins = 0;
  let losses = 0;
  let bestTrade: number | null = null;
  let worstTrade: number | null = null;

  for (const t of trades) {
    const pnl = t.realizedPnl || 0;
    realizedTotal += pnl;
    totalCommission += t.commission ?? 0;

    if (pnl > 0) {
      wins++;
      grossProfit += pnl;
    } else if (pnl < 0) {
      losses++;
      grossLoss += -pnl;
    } else {
      continue; // opening fill — not a win, not a loss, not a best or worst
    }

    if (bestTrade === null || pnl > bestTrade) bestTrade = pnl;
    if (worstTrade === null || pnl < worstTrade) worstTrade = pnl;
  }

  const closes = wins + losses;

  return {
    realizedTotal: round2(realizedTotal),
    netRealizedTotal: round2(realizedTotal - totalCommission),
    totalCommission: round2(totalCommission),
    winRate: closes > 0 ? round2((wins / closes) * 100) : 0,
    wins,
    losses,
    tradeCount: trades.length,
    bestTrade: bestTrade === null ? null : round2(bestTrade),
    worstTrade: worstTrade === null ? null : round2(worstTrade),
    grossProfit: round2(grossProfit),
    grossLoss: round2(grossLoss),
    profitFactor: grossLoss > 0 ? round2(grossProfit / grossLoss) : null,
    avgWin: wins > 0 ? round2(grossProfit / wins) : 0,
    avgLoss: losses > 0 ? round2(grossLoss / losses) : 0,
    // Taken as a direct mean rather than winRate × avgWin − lossRate × avgLoss:
    // the identity holds, but the long form compounds four rounded inputs.
    expectancy: closes > 0 ? round2(realizedTotal / closes) : 0,
  };
}

// ── Equity series ────────────────────────────────────────────────────────────
/**
 * One sample of account equity. Defined here rather than in `types.ts` because
 * the functions below operate on it and this module must stay import-free —
 * that is what lets the test runner load it. `types.ts` re-exports it.
 */
export interface EquityPoint {
  t: number; // epoch ms
  equity: number;
}

export interface DrawdownResult {
  /** Largest peak-to-trough fall, as a percentage of the peak. */
  maxDrawdownPercent: number;
  maxDrawdownAmount: number;
  /** The peak the worst drawdown fell from, and the trough it fell to. */
  peakEquity: number;
  troughEquity: number;
  /** How far below the all-time peak the account sits right now. */
  currentDrawdownPercent: number;
}

/**
 * Maximum drawdown over an equity series.
 *
 * The number every other performance metric here is missing: win rate and total
 * return both say how it ended, and this says what it cost to get there. An
 * account up 20% that was down 60% on the way is not the same account as one
 * that went up in a line, and only this distinguishes them.
 *
 * Must be computed over the *whole* stored series, not the downsampled one the
 * chart receives — a downsample can drop exactly the trough that defines the
 * answer.
 */
export function computeDrawdown(points: EquityPoint[]): DrawdownResult {
  if (points.length === 0) {
    return {
      maxDrawdownPercent: 0,
      maxDrawdownAmount: 0,
      peakEquity: 0,
      troughEquity: 0,
      currentDrawdownPercent: 0,
    };
  }

  let peak = points[0].equity;
  let maxPercent = 0;
  let maxAmount = 0;
  let peakAtWorst = points[0].equity;
  let troughAtWorst = points[0].equity;

  for (const point of points) {
    if (point.equity > peak) peak = point.equity;
    // A wiped-out or negative account has no meaningful percentage to divide by.
    if (peak <= 0) continue;

    const amount = peak - point.equity;
    const percent = (amount / peak) * 100;

    // Strictly greater, so the *first* time the worst drawdown occurs is the one
    // reported. A later, shallower dip from a higher peak must not overwrite it.
    if (percent > maxPercent) {
      maxPercent = percent;
      maxAmount = amount;
      peakAtWorst = peak;
      troughAtWorst = point.equity;
    }
  }

  const latest = points[points.length - 1].equity;
  const currentPercent = peak > 0 && latest < peak ? ((peak - latest) / peak) * 100 : 0;

  return {
    maxDrawdownPercent: round2(maxPercent),
    maxDrawdownAmount: round2(maxAmount),
    peakEquity: round2(peakAtWorst),
    troughEquity: round2(troughAtWorst),
    currentDrawdownPercent: round2(currentPercent),
  };
}

/**
 * Minimum gap between two stored samples.
 *
 * Deliberately under a minute rather than exactly one. The cron samples on a
 * 60s cron, and a 60s floor would make every tick a coin flip on whether it
 * landed a millisecond early — halving the sample rate at random. The floor is
 * here to stop bursts from page loads and fills, not to fight the sampler.
 */
export const EQUITY_MIN_INTERVAL_MS = 50_000;
/** How long a flat account may go unsampled before one is stored anyway. */
export const EQUITY_HEARTBEAT_MS = 15 * 60_000;
/** Equity moves smaller than this are not worth a row. */
export const EQUITY_EPSILON = 0.01;

export interface EquitySampleOptions {
  minIntervalMs?: number;
  heartbeatMs?: number;
  epsilon?: number;
  /** Bypasses every rule. Used at a fill, where the jump is the point. */
  force?: boolean;
}

/**
 * Should this equity sample be stored?
 *
 * The rule this replaces had the interval backwards: it treated "the last point
 * is more than 60s old" as a reason to *write*, so a completely idle account
 * accumulated a duplicate flat point every single minute, and the per-user cap
 * then evicted the real history to make room for them. Here the interval is a
 * floor — nothing is stored inside it — and the heartbeat is the far longer
 * backstop that keeps a flat line drawn.
 */
export function shouldRecordEquityPoint(
  last: EquityPoint | null,
  next: EquityPoint,
  options: EquitySampleOptions = {},
): boolean {
  const {
    minIntervalMs = EQUITY_MIN_INTERVAL_MS,
    heartbeatMs = EQUITY_HEARTBEAT_MS,
    epsilon = EQUITY_EPSILON,
    force = false,
  } = options;

  if (force) return true;
  if (!last) return true;

  const elapsed = next.t - last.t;
  if (elapsed < minIntervalMs) return false;
  if (Math.abs(next.equity - last.equity) > epsilon) return true;

  return elapsed >= heartbeatMs;
}

/**
 * Thins a series for transport, preserving its shape.
 *
 * Retention and payload size are separate problems: drawdown wants every point
 * ever stored, a chart 600px wide cannot draw more than about one point per
 * pixel. This is what lets the first stay accurate without the second growing
 * without bound.
 *
 * The first and last points are always kept — the last is "now", and a chart
 * that stops short of it looks stale.
 */
export function downsampleEquitySeries(points: EquityPoint[], maxPoints: number): EquityPoint[] {
  if (maxPoints < 2 || points.length <= maxPoints) return points;

  const out: EquityPoint[] = [points[0]];
  const step = (points.length - 1) / (maxPoints - 1);

  for (let i = 1; i < maxPoints - 1; i++) {
    out.push(points[Math.round(i * step)]);
  }

  out.push(points[points.length - 1]);
  return out;
}

/**
 * `YYYY-MM-DD` in UTC — the key a daily close is stored under.
 *
 * UTC and not local time, deliberately: the key has to mean the same thing to
 * the cron, the server and every user, and "which day is it" must not depend on
 * where the reader is standing.
 */
export function utcDayKey(ms: number): string {
  const date = new Date(ms);
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

export interface TodayPnlResult {
  amount: number;
  percent: number;
}

/**
 * Change since the previous session's close.
 *
 * `previousClose` is null only for an account that has never seen one, in which
 * case the day's change is measured from the opening balance. The version this
 * replaces fell back to `startingCash` whenever it could not find a point older
 * than midnight — which, with the retention then in force, was essentially
 * always, so the card silently reported lifetime return under a "Today" label.
 */
export function todayPnl(
  currentEquity: number,
  previousClose: number | null,
  startingCash: number,
): TodayPnlResult {
  const reference = previousClose ?? startingCash;
  const amount = round2(currentEquity - reference);

  return {
    amount,
    percent: reference > 0 ? round2((amount / reference) * 100) : 0,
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

// ── Trade journal ────────────────────────────────────────────────────────────
/** Long enough for a real thesis, short enough to stay a note and not an essay. */
export const TRADE_NOTE_MAX_LENGTH = 500;

/**
 * Clean a journal note for storage, or `undefined` if there is nothing to store.
 *
 * The cap is enforced here rather than trusted from the form: `maxLength` on a
 * textarea is a courtesy to the user, not a constraint on the request. Empty and
 * whitespace-only collapse to `undefined` so clearing a note removes the field
 * instead of persisting `''`, which would read as "annotated" everywhere the UI
 * tests for presence.
 */
export function normalizeNote(input: unknown): string | undefined {
  if (typeof input !== 'string') return undefined;

  const cleaned = input
    .replace(/\r\n?/g, '\n') // one newline convention, whatever the client sent
    .replace(/\n{3,}/g, '\n\n') // paragraph breaks survive; blank-line padding does not
    .trim();

  if (cleaned.length === 0) return undefined;

  // Sliced by code point, not UTF-16 unit. A note that happens to end on an
  // emoji at the boundary would otherwise be stored holding half a surrogate
  // pair, which renders as a replacement character forever after.
  const points = [...cleaned];
  if (points.length <= TRADE_NOTE_MAX_LENGTH) return cleaned;
  return points.slice(0, TRADE_NOTE_MAX_LENGTH).join('').trimEnd();
}
