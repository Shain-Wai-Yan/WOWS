'use server';

import { getSessionUserId } from '../../lib/better-auth/session.ts';
import { revalidatePath } from 'next/cache';
import * as orderEngine from '../../lib/paper-trading/order-engine.ts';
import { getExecutionPrice } from '../../lib/paper-trading/pricing.ts';
import { toCsv } from '../../lib/csv.ts';
import { parseSymbol } from '../../lib/alerts/engine.ts';
import type {
  ActionResult,
  OrderSubmissionInput,
  OrderSubmissionResult,
  PortfolioSnapshot,
  LeaderboardEntry,
  TradeDTO,
} from '../../lib/paper-trading/types.ts';
import { canonicalPaperSymbol, type AssetType } from '../../lib/paper-trading/engine.ts';
import { invalidateAiContextCache } from '../../lib/redis/ai-context-cache.ts';
import { getStockQuote } from '../../lib/actions/finnhub.actions.ts';
import { getExchangeRate } from '../../lib/paper-trading/fx.ts';
import { normalizeQuote } from '../../lib/paper-trading/currency.ts';
import { BACKUP_MAINTENANCE_MESSAGE, isBackupWriteBlockedError, withWritePermit } from '../../database/backup-gate.ts';
import { recordActivity } from '../../lib/observability/store.ts';
import { getPublicLeaderboard } from '../../lib/trader-profile/data.ts';
import { connectToDatabase } from '../../database/mongoose.ts';
import { PaperPositionModel } from '../../database/models/paperTrading.model.ts';
import { isCryptoVenue, type CryptoVenue } from '../market-engine/types.ts';
import { getCryptoExecutionQuote } from '../paper-trading/crypto-pricing.ts';

async function getUserId(): Promise<string | null> {
  try {
    return await getSessionUserId();
  } catch (err) {
    console.error('paper-trading auth error:', err);
    return null;
  }
}

const EMPTY: PortfolioSnapshot = {
  authenticated: false,
  valuation: null,
  openOrders: [],
  recentTrades: [],
  equityCurve: [],
  stats: null,
  drawdown: null,
  todayPnl: 0,
  todayPnlPercent: 0,
  recentlyFilledOrders: [],
  fxRates: {},
  hasAcknowledgedSimulatedRisk: false,
};

/** Lightweight screener input; deliberately avoids portfolio valuation and providers. */
export async function getMyPaperPositionSymbols(): Promise<string[]> {
  const userId = await getUserId();
  if (!userId) return [];
  try {
    await connectToDatabase();
    const symbols = await PaperPositionModel.distinct('symbol', { userId, quantity: { $ne: 0 } });
    return symbols.map((symbol) => String(symbol).toUpperCase());
  } catch (error) {
    console.error('getMyPaperPositionSymbols error:', error);
    return [];
  }
}

export async function getPortfolio(): Promise<PortfolioSnapshot> {
  const userId = await getUserId();
  if (!userId) return EMPTY;
  try {
    // Opportunistically fill any resting orders so it feels live while active,
    // then enforce maintenance margin. The margin call is explicit because
    // `evaluateUserOpenOrders` no longer runs it, and because loading this page
    // used to be the one moment a breached account was *shown* the margin-call
    // banner while nothing acted on it.
    await withWritePermit('paper.portfolio-evaluation', async () => {
      const account = await orderEngine.getAccountForUser(userId);
      await orderEngine.evaluateUserOpenOrders(userId, account);
      await orderEngine.runMarginCall(userId, account);
    });
  } catch (err) {
    // A frozen backup intentionally rejects opportunistic maintenance writes.
    // The read-only snapshot remains valid and must still be shown to the user.
    if (!isBackupWriteBlockedError(err)) console.error('getPortfolio evaluation error:', err);
  }
  try {
    return await orderEngine.buildSnapshot(userId);
  } catch (err) {
    console.error('getPortfolio snapshot error:', err);
    return { ...EMPTY, authenticated: true };
  }
}

/**
 * Read-only refresh used by the live portfolio UI.
 *
 * The background worker owns periodic order evaluation and margin enforcement.
 * Refreshing a browser tab should only read its latest snapshot, otherwise an
 * active user turns a 30-second display update into trading work and writes.
 */
export async function getPortfolioSnapshot(): Promise<PortfolioSnapshot> {
  const userId = await getUserId();
  if (!userId) return EMPTY;
  try {
    return await orderEngine.buildSnapshot(userId);
  } catch (err) {
    console.error('getPortfolioSnapshot error:', err);
    return { ...EMPTY, authenticated: true };
  }
}

export async function placeOrder(input: OrderSubmissionInput): Promise<ActionResult<OrderSubmissionResult>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };
  try {
    const sanitizedInput: OrderSubmissionInput = {
      ...input,
      allowOffHours: process.env.NODE_ENV === 'test' ? Boolean(input.allowOffHours) : false,
      referenceDate: process.env.NODE_ENV === 'test' ? input.referenceDate : undefined,
    };
    const res = await withWritePermit('paper.place-order', () => orderEngine.placeOrderForUser(userId, sanitizedInput));
    if (!res.ok) return { success: false, error: res.error };
    // The receipt is authoritative. Cache, telemetry, or quote failures must
    // never turn an accepted order into a failed submission in the UI.
    let snapshot: PortfolioSnapshot | null = null;
    try {
      revalidatePath('/trade');
      await invalidateAiContextCache(userId);
      if (!res.replayed) void recordActivity({ actorId: userId, feature: 'paper_trading', action: 'order_placed' });
      snapshot = await orderEngine.buildSnapshot(userId);
    } catch (error) {
      console.error('Accepted order snapshot refresh deferred:', error);
    }
    return { success: true, data: { receipt: res.receipt, snapshot } };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    console.error('placeOrder error:', err);
    return { success: false, error: 'Failed to place order' };
  }
}

export async function cancelOrder(orderId: string): Promise<ActionResult<PortfolioSnapshot>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };
  try {
    const res = await withWritePermit('paper.cancel-order', () => orderEngine.cancelOrderForUser(userId, orderId));
    if (!res.ok) return { success: false, error: res.error };
    revalidatePath('/trade');
    await invalidateAiContextCache(userId);
    void recordActivity({ actorId: userId, feature: 'paper_trading', action: 'order_cancelled' });
    return { success: true, data: await orderEngine.buildSnapshot(userId) };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    console.error('cancelOrder error:', err);
    return { success: false, error: 'Failed to cancel order' };
  }
}

/**
 * Save or clear a trade's journal note.
 *
 * Returns the stored note rather than a fresh `PortfolioSnapshot`, unlike the
 * order actions above, and deliberately does **not** `revalidatePath('/trade')`.
 * Revalidating re-runs the page, which calls `getPortfolio()` — so saving a
 * sentence of your own prose would re-quote every held symbol, fill resting
 * orders and run a margin call. Editing a note changes nothing a server
 * component renders, and the client patches the one row it edited.
 */
export async function annotateTrade(
  tradeId: string,
  note: string,
): Promise<ActionResult<{ note?: string }>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };
  try {
    const res = await withWritePermit('paper.annotate-trade', () => orderEngine.annotateTradeForUser(userId, tradeId, note));
    if (!res.ok) return { success: false, error: res.error };
    return { success: true, data: { note: res.note } };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    console.error('annotateTrade error:', err);
    return { success: false, error: 'Failed to save note' };
  }
}

export async function resetAccount(): Promise<ActionResult<PortfolioSnapshot>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };
  try {
    await withWritePermit('paper.reset-account', () => orderEngine.resetAccountForUser(userId));
    revalidatePath('/trade');
    await invalidateAiContextCache(userId);
    void recordActivity({ actorId: userId, feature: 'paper_trading', action: 'account_reset' });
    return { success: true, data: await orderEngine.buildSnapshot(userId) };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    console.error('resetAccount error:', err);
    return { success: false, error: 'Failed to reset account' };
  }
}

/**
 * The user's full trade history as a CSV document.
 *
 * Composed here rather than in the engine: which columns, in which order, with
 * dates in which format, is presentation. The engine returns rows and
 * `lib/csv.ts` does the quoting.
 *
 * Timestamps go out as ISO 8601 UTC. A locale-formatted date is friendlier to
 * read and ambiguous to parse — 03/08/2026 is two different days depending on
 * who opens it — and this file is meant to be loaded into something else.
 */
export async function exportTrades(): Promise<ActionResult<{ csv: string; filename: string }>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };
  try {
    const trades = await orderEngine.exportTradesForUser(userId);
    const csv = toCsv(
      ['Executed At (UTC)', 'Symbol', 'Side', 'Quantity', 'Price', 'Commission', 'Realized P&L', 'Note'],
      trades.map((t) => [t.executedAt, t.symbol, t.side, t.quantity, t.priceNative, t.commission, t.realizedPnl, t.note]),
    );
    return {
      success: true,
      data: { csv, filename: `wows-trades-${new Date().toISOString().slice(0, 10)}.csv` },
    };
  } catch (err) {
    console.error('exportTrades error:', err);
    return { success: false, error: 'Failed to export trades' };
  }
}

export async function getTradeHistory(): Promise<ActionResult<TradeDTO[]>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };
  try {
    return { success: true, data: await orderEngine.exportTradesForUser(userId) };
  } catch (err) {
    console.error('getTradeHistory error:', err);
    return { success: false, error: 'Failed to load trade history' };
  }
}

export async function getLivePrice(symbol: string, assetType: AssetType): Promise<number | null> {
  const userId = await getUserId();
  if (!userId) return null;
  if (assetType !== 'stock' && assetType !== 'crypto') return null;

  const canonical = canonicalPaperSymbol(symbol, assetType);
  const parsedSymbol = parseSymbol(canonical);
  if ('error' in parsedSymbol) return null;

  try {
    return await getExecutionPrice(parsedSymbol.value, assetType);
  } catch {
    return null;
  }
}

export async function getLiveQuoteAndFx(
  symbol: string,
  assetType: AssetType,
  venue?: CryptoVenue | 'auto',
): Promise<{
  priceNative: number;
  quoteCurrency: string;
  currency: string;
  minorUnitFactor: number;
  fxRate: number;
  bid?: number;
  ask?: number;
  spread?: number;
  venue?: CryptoVenue;
  asOf?: number;
} | null> {
  const userId = await getUserId();
  if (!userId) return null;
  if (assetType !== 'stock' && assetType !== 'crypto') return null;
  if (venue !== undefined && venue !== 'auto' && !isCryptoVenue(String(venue))) return null;

  const canonical = canonicalPaperSymbol(symbol, assetType);
  const parsedSymbol = parseSymbol(canonical);
  if ('error' in parsedSymbol) return null;

  try {
    let priceNative = 0;
    let quoteCurrency = 'USD';
    let minorUnitFactor = 1;
    let currency = 'USD';
    let bid: number | undefined;
    let ask: number | undefined;
    let spread: number | undefined;
    let resolvedVenue: CryptoVenue | undefined;
    let asOf: number | undefined;

    if (assetType === 'crypto') {
      const cryptoQuote = await getCryptoExecutionQuote({
        symbol: parsedSymbol.value,
        venue: venue || 'auto',
        fresh: true,
      });

      if (cryptoQuote) {
        priceNative = cryptoQuote.last || cryptoQuote.executionPrice;
        quoteCurrency = cryptoQuote.quoteCurrency;
        currency = cryptoQuote.quoteCurrency;
        bid = cryptoQuote.bid;
        ask = cryptoQuote.ask;
        spread = Math.max(0, cryptoQuote.ask - cryptoQuote.bid);
        resolvedVenue = cryptoQuote.venue;
        asOf = cryptoQuote.exchangeTimestamp ?? cryptoQuote.receivedAt;
      } else return null;
    } else {
      const quote = await getStockQuote(parsedSymbol.value);
      if (quote) {
        const normalized = normalizeQuote(quote.price, quote.currency);
        priceNative = normalized.priceNative;
        quoteCurrency = normalized.quoteCurrency;
        currency = normalized.accountingCurrency;
        minorUnitFactor = normalized.minorUnitFactor;
        asOf = quote.timestamp;
      }
    }

    if (!priceNative) return null;

    let fxRate = 1.0;
    if (currency !== 'USD') {
      try {
        fxRate = await getExchangeRate(currency, 'USD');
      } catch {
        if (currency !== 'USDT' && currency !== 'USDC') return null;
        fxRate = 1.0;
      }
    }

    return {
      priceNative,
      quoteCurrency,
      currency,
      minorUnitFactor,
      fxRate,
      bid,
      ask,
      spread,
      venue: resolvedVenue,
      asOf: typeof asOf === 'number' && asOf > 0 && Number.isFinite(new Date(asOf).getTime()) ? asOf : undefined,
    };
  } catch {
    return null;
  }
}

export async function getLeaderboard(): Promise<LeaderboardEntry[]> {
  const userId = await getUserId();
  try {
    return await getPublicLeaderboard(userId);
  } catch (err) {
    console.error('getLeaderboard error:', err);
    return [];
  }
}

/**
 * Persists explicit user acknowledgement of simulated paper trading risk
 * and non-brokerage educational environment.
 */
export async function acknowledgeSimulatedRisk(): Promise<ActionResult<{ acknowledged: boolean }>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };
  try {
    await withWritePermit('paper.risk-acknowledgement', async () => {
      await connectToDatabase();
      const account = await orderEngine.getAccountForUser(userId);
      account.hasAcknowledgedSimulatedRisk = true;
      account.acknowledgedSimulatedRiskAt = new Date();
      await account.save();
    });
    return { success: true, data: { acknowledged: true } };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) {
      return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    }
    console.error('acknowledgeSimulatedRisk error:', err);
    return { success: false, error: 'Failed to record acknowledgement' };
  }
}

import {
  evaluateBtcMacroRegime,
  calculateDriftBands,
  type MacroRegimeStatus,
  type DriftBandAnalysis,
} from '../../lib/bot-trading/core-regime.ts';

export interface CoreSatelliteStatusResult {
  coreBalance: number;
  botEquity: number;
  totalPortfolioEquity: number;
  targetCoreRatio: number;
  targetTacticalRatio: number;
  driftTolerance: number;
  macroRegime: MacroRegimeStatus;
  driftAnalysis: DriftBandAnalysis;
}

/**
 * Retrieves the Option C Core-Satellite portfolio status, evaluates the
 * 200-day BTC macro regime off-ramp, and calculates dynamic drift bands.
 */
export async function getCoreSatelliteStatus(
  dailyBtcCloses: number[] = []
): Promise<ActionResult<CoreSatelliteStatusResult>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };

  try {
    await connectToDatabase();
    const account = await orderEngine.getAccountForUser(userId);

    const coreBalance = Number(account.coreBalance ?? 7000);
    const botEquity = Number(account.botEquity ?? 3000);
    const targetCoreRatio = Number(account.targetCoreRatio ?? 0.70);
    const targetTacticalRatio = Number(account.targetTacticalRatio ?? 0.30);
    const driftTolerance = Number(account.driftBandTolerance ?? 0.05);

    const macroRegime = evaluateBtcMacroRegime(dailyBtcCloses);
    const isAlreadyDefensive = Boolean(account.isMacroDefensive);
    const isRegimeDefensive = Boolean(macroRegime.isDefensive);

    // Current actual holdings before any rebalancing triggered by this evaluation:
    const btcUsd = coreBalance * (isAlreadyDefensive ? 0.30 : 0.60);
    const solUsd = coreBalance * (isAlreadyDefensive ? 0.125 : 0.25);
    const yieldUsd = coreBalance * (isAlreadyDefensive ? 0.575 : 0.15);

    // Target analysis compares current holdings against the active macro regime:
    const driftAnalysis = calculateDriftBands(
      { btcUsd, solUsd, yieldUsd, tacticalUsd: botEquity },
      isRegimeDefensive,
      driftTolerance
    );

    return {
      success: true,
      data: {
        coreBalance,
        botEquity,
        totalPortfolioEquity: coreBalance + botEquity,
        targetCoreRatio,
        targetTacticalRatio,
        driftTolerance,
        macroRegime,
        driftAnalysis,
      },
    };
  } catch (err) {
    console.error('getCoreSatelliteStatus error:', err);
    return { success: false, error: 'Failed to retrieve core-satellite status' };
  }
}

