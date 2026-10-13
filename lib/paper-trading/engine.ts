/**
 * Pure paper-trading math engine — no I/O, no DB, no network.
 *
 * Everything here is deterministic and unit-testable: order fills, average-cost
 * basis, sign-aware realized/unrealized P&L, account valuation, buying power and
 * margin (Reg-T style). Server actions and the Inngest engine call these.
 */

import { getCryptoBase } from '../instruments/crypto-symbol.ts';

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
  /** Native quote currency. New records always set this; legacy records read as USD. */
  currency?: string;
  /** Average entry price in native currency (for display/chart). */
  avgCostNative?: number;
  /** Exact USD amount spent (for accurate P&L). */
  costBasisUsd?: number;
  /** Legacy alias retained only while old records are being migrated. */
  avgCost?: number;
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

/**
 * Prices need materially more precision than cash. Two-decimal rounding turns
 * legitimate sub-cent crypto prices into zero, so retain eight significant
 * digits (up to twelve decimal places) while keeping ordinary stock prices at
 * familiar cent precision.
 */
export function roundExecutionPrice(value: number): number {
  if (!Number.isFinite(value) || value === 0) return value;
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const decimals = Math.min(12, Math.max(2, 7 - magnitude));
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

// ── Symbol normalization ─────────────────────────────────────────────────────
/**
 * Canonicalizes a ticker for paper trading.
 * Stocks preserve their exchange suffix (e.g. `0700.HK`, `UBI.PA`, `AAPL`).
 * Crypto pairs (BTC, BTC-USD, BTCUSD, BTC-USDT) all normalize to `<BASE>USDT`
 * matching Binance and the terminal's watchlist.
 */
export function canonicalPaperSymbol(rawSymbol: string, assetType: AssetType = 'stock'): string {
  const sym = String(rawSymbol ?? '').trim().toUpperCase();
  if (!sym) return '';
  const isExplicitCryptoExchange = /^(BINANCE|OKX|COINBASE|BITSTAMP|BYBIT|KRAKEN):/i.test(sym);
  if (assetType !== 'crypto' && !isExplicitCryptoExchange) return sym;

  const withoutVenue = sym.replace(/^[A-Z0-9_-]+:/i, '');
  const clean = withoutVenue.replace(/[-/_]/g, '');
  if (clean === 'USDT') return clean;
  const base = getCryptoBase(withoutVenue);
  if (base) return `${base}USDT`;
  return clean.endsWith('USDT') ? clean : `${clean}USDT`;
}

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
  // A marketable limit receives the live price when it is better; adverse
  // simulated slippage is capped at the user's limit below.
  if (type === 'limit' && limitPrice != null) base = livePrice;
  if (type === 'stop' && stopPrice != null) base = livePrice; // stop becomes a market order once triggered
  const slip = (SLIPPAGE_BPS / 10_000) * base;
  const rawFill = roundExecutionPrice(side === 'buy' ? base + slip : base - slip);

  // Invariant: Simulated slippage must never cause an order with a limit to fill worse than its limit
  if (limitPrice != null) {
    if (side === 'buy') return Math.min(rawFill, limitPrice);
    if (side === 'sell') return Math.max(rawFill, limitPrice);
  }

  return rawFill;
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
  currencyOrDelta: string | number,
  deltaOrPrice: number,
  priceOrFx?: number,
  fxOrCommission: number = 1,
  commissionUsd: number = COMMISSION,
): FillResult {
  // Keep the original pure-function signature working for existing callers and
  // old journals while the database migration rolls out:
  //   (cash, pos, symbol, type, delta, price, commission)
  // New callers use:
  //   (cash, pos, symbol, type, currency, delta, priceNative, fxRate, commission)
  const legacyCall = typeof currencyOrDelta === 'number';
  const currency = legacyCall ? position?.currency ?? 'USD' : currencyOrDelta;
  const signedDelta = legacyCall ? currencyOrDelta : deltaOrPrice;
  const fillPriceNative = legacyCall ? deltaOrPrice : priceOrFx ?? 0;
  const fxRate = legacyCall ? 1 : fxOrCommission;
  const fee = legacyCall ? priceOrFx ?? COMMISSION : commissionUsd;

  if (!Number.isFinite(signedDelta) || !Number.isFinite(fillPriceNative) || !Number.isFinite(fxRate) || fxRate <= 0) {
    throw new Error('Invalid fill values');
  }

  const oldQty = position?.quantity ?? 0;
  const oldAvgNative = position?.avgCostNative ?? position?.avgCost ?? 0;
  const oldCostBasisUsd = position?.costBasisUsd ?? Math.abs(oldQty) * oldAvgNative * fxRate;
  const newQty = oldQty + signedDelta;
  const currencyChanged = Boolean(
    position?.currency && position.currency.toUpperCase() !== String(currency).toUpperCase(),
  );

  const notionalUsd = signedDelta * fillPriceNative * fxRate;
  const newCash = round2(cash - notionalUsd - fee);

  let realizedPnlUsd = 0;
  let resultAvgNative = oldAvgNative;
  let newCostBasisUsd = oldCostBasisUsd;

  const increasing = oldQty === 0 || Math.sign(signedDelta) === Math.sign(oldQty);

  if (increasing) {
    const absOld = Math.abs(oldQty);
    const absAdd = Math.abs(signedDelta);
    resultAvgNative = absOld + absAdd === 0 ? fillPriceNative : (absOld * oldAvgNative + absAdd * fillPriceNative) / (absOld + absAdd);
    newCostBasisUsd = oldCostBasisUsd + (absAdd * fillPriceNative * fxRate);
  } else {
    const closedQty = Math.min(Math.abs(signedDelta), Math.abs(oldQty));
    const frac = closedQty / Math.abs(oldQty);
    const closedCostUsd = oldCostBasisUsd * frac;
    const proceedsUsd = closedQty * fillPriceNative * fxRate;

    realizedPnlUsd = oldQty > 0
      ? proceedsUsd - closedCostUsd
      : closedCostUsd - proceedsUsd;

    // Net proceeds: subtract commission from realized P&L on closing trades
    // Realized P&L stays before fees. Fees are carried separately on the trade
    // and in computeStats, which prevents opening fills from becoming losses.
    realizedPnlUsd = round2(realizedPnlUsd);

    if (Math.abs(signedDelta) > Math.abs(oldQty)) {
      // Flipped through zero
      resultAvgNative = fillPriceNative;
      const openedQty = Math.abs(signedDelta) - Math.abs(oldQty);
      newCostBasisUsd = openedQty * fillPriceNative * fxRate;
    } else {
      resultAvgNative = oldAvgNative;
      newCostBasisUsd = oldCostBasisUsd - closedCostUsd;
    }
  }

  // Strict zero-quantity handling to prevent floating point residue
  if (Math.abs(newQty) < 1e-9) {
    return { newCash, newPosition: null, realizedPnl: realizedPnlUsd };
  }

  // A venue or pair change can move an existing crypto position from one
  // quote currency to another. Historical USD basis is authoritative; raw
  // native prices from different currencies must never be averaged together.
  if (currencyChanged) {
    resultAvgNative = newCostBasisUsd / (Math.abs(newQty) * fxRate);
  }

  const newPosition = {
    symbol,
    assetType,
    quantity: newQty,
    currency,
    avgCostNative: roundExecutionPrice(resultAvgNative),
    costBasisUsd: round2(newCostBasisUsd),
    ...(legacyCall ? { avgCost: roundExecutionPrice(resultAvgNative) } : {}),
  };

  return {
    newCash,
    newPosition: legacyCall
      ? { symbol, assetType, quantity: newQty, avgCost: roundExecutionPrice(resultAvgNative) }
      : newPosition,
    realizedPnl: realizedPnlUsd,
  };
}

// ── Valuation, buying power & margin ─────────────────────────────────────────
export interface ValuedPosition extends PositionState {
  priceNative: number;
  priceUsd: number;
  /** Legacy display alias; use priceNative in new code. */
  price: number;
  /** Legacy display alias; use avgCostNative in new code. */
  avgCost: number;
  marketValue: number; // USD, signed (negative for shorts)
  unrealizedPnl: number; // USD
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
  /** Accounting currencies valued using entry FX because no current rate was available. */
  missingFxRates: string[];
  positions: ValuedPosition[];
}

/** Value an account given current prices (`prices[symbol]`). Missing prices fall back to avgCost. */
export function valuePortfolio(
  cash: number,
  startingCash: number,
  positions: PositionState[],
  prices: Record<string, number>,
  dayChange: Record<string, number> = {},
  fxRates: Record<string, number> = {},
): PortfolioValuation {
  let longMarketValue = 0;
  let shortMarketValue = 0;
  let totalUnrealizedPnl = 0;
  const missingPrices: string[] = [];
  const missingFxRates: string[] = [];

  const raw = positions.map((p) => {
    const suppliedPrice = prices[p.symbol];
    const hasUsablePrice =
      typeof suppliedPrice === 'number' && Number.isFinite(suppliedPrice) && suppliedPrice > 0;
    const avgCostNative = p.avgCostNative ?? p.avgCost ?? 0;
    if (!hasUsablePrice) {
      missingPrices.push(p.symbol);
    }

    const currency = (p.currency ?? 'USD').toUpperCase();
    // A legacy position has no historical FX metadata. It was created under the
    // old USD-only engine, so USD is the only safe default. For a migrated
    // foreign position, use its entry FX as a temporary valuation fallback if a
    // provider is unavailable; never pretend a JPY/EUR price is USD.
    const entryFx = avgCostNative > 0 && Math.abs(p.costBasisUsd ?? 0) > 0
      ? Math.abs(p.costBasisUsd ?? 0) / (Math.abs(p.quantity) * avgCostNative)
      : 1;
    const suppliedFx = fxRates[currency];
    const hasUsableFx = currency === 'USD' ||
      (typeof suppliedFx === 'number' && Number.isFinite(suppliedFx) && suppliedFx > 0);
    if (!hasUsableFx && currency !== 'USD') missingFxRates.push(currency);
    const fxRate = currency === 'USD'
      ? 1
      : hasUsableFx
        ? suppliedFx
        : (Number.isFinite(entryFx) && entryFx > 0 ? entryFx : 1);
    // The shared crypto pricing sweep deliberately returns USD-normalized
    // prices (`BTC-USD`) so one symbol has one value across every account.
    // Positions still retain their venue-native quote currency for display and
    // execution history, so convert the USD observation back to that native
    // unit exactly once. Stocks continue to arrive in their native currency.
    const priceNative = p.assetType === 'crypto' && hasUsablePrice
      ? suppliedPrice / fxRate
      : hasUsablePrice
        ? suppliedPrice
        : avgCostNative;
    const priceUsd = p.assetType === 'crypto' && hasUsablePrice
      ? suppliedPrice
      : priceNative * fxRate;
    const marketValue = p.quantity * priceUsd; // signed USD

    // sign-aware P&L in USD
    const costBasisUsd = Math.abs(p.costBasisUsd ?? (Math.abs(p.quantity) * avgCostNative * fxRate));
    const unrealizedPnl = p.quantity > 0
      ? marketValue - costBasisUsd
      : costBasisUsd - Math.abs(marketValue);

    const unrealizedPnlPercent = costBasisUsd > 0 ? (unrealizedPnl / costBasisUsd) * 100 : 0;

    if (p.quantity > 0) longMarketValue += marketValue;
    else shortMarketValue += Math.abs(marketValue);
    totalUnrealizedPnl += unrealizedPnl;

    return { p: { ...p, currency, avgCostNative, costBasisUsd }, priceNative, priceUsd, marketValue, unrealizedPnl, unrealizedPnlPercent };
  });

  const grossExposure = longMarketValue + shortMarketValue;

  const valued: ValuedPosition[] = raw.map(({ p, priceNative, priceUsd, marketValue, unrealizedPnl, unrealizedPnlPercent }) => ({
    ...p,
    priceNative: roundExecutionPrice(priceNative),
    priceUsd: roundExecutionPrice(priceUsd),
    price: roundExecutionPrice(priceNative),
    avgCost: roundExecutionPrice(p.avgCostNative ?? p.avgCost ?? 0),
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
    missingFxRates: [...new Set(missingFxRates)],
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
  priceNative: number,
  buyingPower: number,
  existingQty: number,
  fxRate: number = 1.0,
): { ok: boolean; reason?: string } {
  if (!Number.isFinite(quantity) || quantity <= 0) return { ok: false, reason: 'Quantity must be positive' };
  if (!Number.isFinite(priceNative) || priceNative <= 0) return { ok: false, reason: 'Price must be positive' };
  if (!Number.isFinite(fxRate) || fxRate <= 0) return { ok: false, reason: 'FX rate unavailable' };
  if (!Number.isFinite(buyingPower) || buyingPower < 0) return { ok: false, reason: 'Buying power unavailable' };
  const signedDelta = side === 'buy' ? quantity : -quantity;
  const isReducing = existingQty !== 0 && Math.sign(signedDelta) !== Math.sign(existingQty);
  // Only the portion that increases/opens exposure needs buying power. Pure
  // reductions/closes never require buying power (and the tiny commission must
  // not block closing a position even when fully margined).
  const openingQty = isReducing ? Math.max(0, Math.abs(signedDelta) - Math.abs(existingQty)) : Math.abs(signedDelta);
  if (openingQty <= 0) return { ok: true };
  const needed = openingQty * priceNative * fxRate + COMMISSION;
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

export interface TradeStatTotals {
  realizedTotal: number;
  totalCommission: number;
  grossProfit: number;
  grossLoss: number;
  wins: number;
  losses: number;
  tradeCount: number;
  bestTrade: number | null;
  worstTrade: number | null;
}

/** Format pre-aggregated trade totals using the same rounding as computeStats. */
export function computeStatsFromTotals(totals: TradeStatTotals): TradeStats {
  const closes = totals.wins + totals.losses;
  return {
    realizedTotal: round2(totals.realizedTotal),
    netRealizedTotal: round2(totals.realizedTotal - totals.totalCommission),
    totalCommission: round2(totals.totalCommission),
    winRate: closes > 0 ? round2((totals.wins / closes) * 100) : 0,
    wins: totals.wins,
    losses: totals.losses,
    tradeCount: totals.tradeCount,
    bestTrade: totals.bestTrade === null ? null : round2(totals.bestTrade),
    worstTrade: totals.worstTrade === null ? null : round2(totals.worstTrade),
    grossProfit: round2(totals.grossProfit),
    grossLoss: round2(totals.grossLoss),
    profitFactor: totals.grossLoss > 0 ? round2(totals.grossProfit / totals.grossLoss) : null,
    avgWin: totals.wins > 0 ? round2(totals.grossProfit / totals.wins) : 0,
    avgLoss: totals.losses > 0 ? round2(totals.grossLoss / totals.losses) : 0,
    expectancy: closes > 0 ? round2(totals.realizedTotal / closes) : 0,
  };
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

  return computeStatsFromTotals({
    realizedTotal,
    totalCommission,
    grossProfit,
    grossLoss,
    wins,
    losses,
    tradeCount: trades.length,
    bestTrade,
    worstTrade,
  });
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
  triggeredAt?: Date | null,
): boolean {
  if (type === 'market') return true;
  if (type === 'limit' && limitPrice != null) {
    return side === 'buy' ? livePrice <= limitPrice : livePrice >= limitPrice;
  }
  if (type === 'stop' && stopPrice != null) {
    // A stop order triggers once the price moves through the stop.
    // Once triggered (indicated by triggeredAt being present, or by price reaching the stop),
    // it behaves as an active limit order (if limitPrice is set) or as a market order.
    const isTriggered = Boolean(triggeredAt) || (side === 'buy' ? livePrice >= stopPrice : livePrice <= stopPrice);
    if (!isTriggered) return false;

    // If a stop-limit order also specifies a limit price, it must be marketable within that limit
    if (limitPrice != null) {
      const limitMarketable = side === 'buy' ? livePrice <= limitPrice : livePrice >= limitPrice;
      if (!limitMarketable) return false;
    }
    return true;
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
