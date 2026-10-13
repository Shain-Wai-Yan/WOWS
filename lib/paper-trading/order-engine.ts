/* eslint-disable @typescript-eslint/no-explicit-any -- maps loosely-typed Mongoose lean() docs */
/**
 * Database-operating order engine. Pure-by-userId (no auth here — callers supply
 * the userId). Shared by the auth'd server actions and the always-on paper worker so fills
 * behave identically whether triggered on page load or in the background.
 */
import { connectToDatabase } from '../../database/mongoose.ts';
import {
  PaperAccountModel,
  PaperPositionModel,
  PaperOrderModel,
  PaperTradeModel,
  PaperEquityPointModel,
  type PaperAccount,
} from '../../database/models/paperTrading.model.ts';
import { PaperWorkModel } from '../../database/models/paperWork.model.ts';
import { PaperSubmissionModel, type PaperSubmission } from '../../database/models/paperSubmission.model.ts';
import { Types, type ClientSession } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { submissionIdentity } from './submission.ts';
import { isPaperOrderRateLimited } from '../redis/rate-limit.ts';
import type { OrderSubmissionInput, OrderReceipt } from './types.ts';
import * as engine from '../../lib/paper-trading/engine.ts';
import { parseSymbol } from '../../lib/alerts/engine.ts';
import { getPricesForSymbols, getQuotesForSymbols, getQuoteTimestamp } from '../../lib/paper-trading/pricing.ts';
import { getCryptoExecutionQuote } from '../../lib/paper-trading/crypto-pricing.ts';
import { isCryptoVenue, type CryptoVenue } from '../../lib/market-engine/types.ts';
import { getStockQuote } from '../../lib/actions/finnhub.actions.ts';
import {
  getExchangeRateQuote,
  getExchangeRates,
  type FxRateQuote,
} from '../../lib/paper-trading/fx.ts';
import { normalizeQuote } from '../../lib/paper-trading/currency.ts';
import { getMarketStatus, exchangeForSymbol } from '../../lib/exchange-metadata.ts';
import { nextCheckDelay, type MarginRisk } from '../../lib/paper-trading/work-schedule.ts';
import { calculateRiskSize, type RiskSizingMetadata } from '../../lib/paper-trading/risk-sizing.ts';
import type {
  OrderDTO,
  TradeDTO,
  PlaceOrderInput,
  PortfolioSnapshot,
  EquityPoint,
} from '../../lib/paper-trading/types.ts';

/** How long dense samples are kept. Long enough for 1D and 1W to be real. */
const INTRADAY_RETENTION_MS = 7 * 24 * 3600 * 1000;
/**
 * Per-user ceiling on intraday rows. A safety valve, not the retention policy —
 * with a 60s floor between samples, a week cannot reach this. If it ever fires,
 * something is writing far more often than it should.
 */
const MAX_INTRADAY_POINTS = 5000;
/** A crashed worker cannot hold this lease forever. */
const MARGIN_CALL_LEASE_MS = 2 * 60 * 1000;

/** How many points the chart receives, whatever the stored history looks like. */
const CHART_POINTS = 600;

/**
 * Append an equity sample, and keep that day's close up to date.
 *
 * `force` bypasses the sampling rules and is used at a fill: equity jumps
 * discontinuously there (commission plus slippage), and that step is the most
 * informative point on the whole curve.
 *
 * The daily row is an upsert keyed on the UTC day, so the last write of a day
 * is that day's close by construction. No separate end-of-day job, nothing to
 * miss if a user goes quiet at noon, and re-running it is harmless.
 */
async function recordEquityPoint(
  userId: string,
  equity: number,
  cash: number,
  options: { force?: boolean; now?: number } = {},
): Promise<void> {
  const now = options.now ?? Date.now();

  const lastDoc = await PaperEquityPointModel.findOne({ userId, kind: 'intraday' })
    .sort({ timestamp: -1 })
    .select('equity timestamp')
    .lean();

  const last = lastDoc
    ? { t: new Date((lastDoc as any).timestamp).getTime(), equity: (lastDoc as any).equity }
    : null;

  if (!engine.shouldRecordEquityPoint(last, { t: now, equity }, { force: options.force })) return;

  const timestamp = new Date(now);
  const day = engine.utcDayKey(now);

  await Promise.all([
    PaperEquityPointModel.create({ userId, equity, cash, timestamp, kind: 'intraday' }),
    // The filter's equality fields are applied on insert, so userId/day/kind
    // must not be repeated in $setOnInsert — repeating them is how you get a
    // "conflict at 'kind'" from the driver.
    PaperEquityPointModel.updateOne(
      { userId, day, kind: 'daily' },
      { $set: { equity, cash, timestamp } },
      { upsert: true },
    ),
  ]);

  const count = await PaperEquityPointModel.countDocuments({ userId, kind: 'intraday' });
  if (count > MAX_INTRADAY_POINTS) {
    const oldest = await PaperEquityPointModel.find({ userId, kind: 'intraday' })
      .sort({ timestamp: 1 })
      .limit(count - MAX_INTRADAY_POINTS)
      .select('_id')
      .lean();
    await PaperEquityPointModel.deleteMany({ _id: { $in: (oldest as any[]).map((o) => o._id) } });
  }
}

/**
 * Drops intraday samples past their retention, for every user at once.
 *
 * One indexed range delete per cron tick, rather than the previous
 * read-then-delete on every single write. Daily rows are never swept — they are
 * the long history.
 */
export async function pruneIntradayEquityPoints(now: number = Date.now()): Promise<number> {
  await connectToDatabase();

  const result = await PaperEquityPointModel.deleteMany({
    kind: 'intraday',
    timestamp: { $lt: new Date(now - INTRADAY_RETENTION_MS) },
  });

  return result.deletedCount ?? 0;
}

/**
 * The previous UTC day's close, or null for an account that has never seen one.
 *
 * This is what "Today's P&L" measures from. The version it replaces scanned the
 * in-memory curve for the last point before midnight — and since the curve only
 * reached back eight hours, there usually was no such point, so it silently fell
 * back to the opening balance and reported lifetime return under a "Today"
 * label.
 */
async function previousDailyClose(userId: string, now: number): Promise<number | null> {
  const doc = await PaperEquityPointModel.findOne({
    userId,
    kind: 'daily',
    day: { $lt: engine.utcDayKey(now) },
  })
    .sort({ day: -1 })
    .select('equity')
    .lean();

  return doc ? (doc as any).equity : null;
}

type EngineResult = { ok: true } | { ok: false; error: string };

// ── Helpers ──────────────────────────────────────────────────────────────────
async function getOrCreateAccount(userId: string): Promise<PaperAccount> {
  let account = await PaperAccountModel.findOne({ userId });
  if (!account) {
    try {
      account = await PaperAccountModel.create({
        userId,
        cash: engine.STARTING_CASH,
        startingCash: engine.STARTING_CASH,
        resetCount: 0,
        createdAt: new Date(),
      });
      await recordEquityPoint(userId, engine.STARTING_CASH, engine.STARTING_CASH);
    } catch (error: unknown) {
      // Two first-touch requests can race. The unique userId index is the
      // arbiter; recover the winner instead of surfacing a transient duplicate
      // key error to the user.
      if (!(error && typeof error === 'object' && 'code' in error && error.code === 11000)) {
        throw error;
      }
      account = await PaperAccountModel.findOne({ userId });
      if (!account) throw error;
    }
  }
  return account;
}

/** The account document, created on first touch. Exposed for callers that need
 *  to hand the same instance to several engine calls in one request. */
export async function getAccountForUser(userId: string): Promise<PaperAccount> {
  await connectToDatabase();
  return getOrCreateAccount(userId);
}

async function loadPositionStates(userId: string): Promise<engine.PositionState[]> {
  const docs = await PaperPositionModel.find({ userId }).lean();
  return docs.map((d: any) => ({
    symbol: engine.canonicalPaperSymbol(String(d.symbol), d.assetType),
    assetType: d.assetType,
    quantity: d.quantity,
    currency: String(d.currency || 'USD').toUpperCase(),
    avgCostNative: Number(d.avgCostNative ?? d.avgCost ?? 0),
    costBasisUsd: Number(d.costBasisUsd ?? Math.abs(d.quantity) * Number(d.avgCostNative ?? d.avgCost ?? 0)),
  }));
}

const toOrderDTO = (o: any): OrderDTO => ({
  id: String(o._id),
  symbol: o.symbol,
  assetType: o.assetType,
  side: o.side,
  type: o.type,
  quantity: o.quantity,
  currency: String(o.currency || 'USD').toUpperCase(),
  executionCurrency: o.executionCurrency
    ? String(o.executionCurrency).toUpperCase()
    : o.status === 'filled' ? String(o.currency || 'USD').toUpperCase() : undefined,
  estimatedFxRate: Number.isFinite(o.estimatedFxRate)
    ? o.estimatedFxRate
    : String(o.currency || 'USD').toUpperCase() === 'USD' ? 1 : 0,
  estimatedUsdValue: o.estimatedUsdValue ?? undefined,
  executionFxRate: Number.isFinite(o.executionFxRate)
    ? o.executionFxRate
    : o.status === 'filled' && Number.isFinite(o.estimatedFxRate) ? o.estimatedFxRate : undefined,
  filledUsdValue: o.filledUsdValue
    ?? (o.status === 'filled' ? o.estimatedUsdValue : undefined),
  limitPrice: o.limitPrice ?? undefined,
  stopPrice: o.stopPrice ?? undefined,
  timeInForce: o.timeInForce,
  status: o.status,
  filledPrice: o.filledPrice ?? undefined,
  filledQty: o.filledQty ?? undefined,
  reason: o.reason ?? undefined,
  thesis: o.thesis ?? undefined,
  riskSizing: o.riskSizing ?? undefined,
  parentOrderId: o.parentOrderId ? String(o.parentOrderId) : undefined,
  ocoGroupId: o.ocoGroupId ?? undefined,
  createdAt: new Date(o.createdAt).toISOString(),
  filledAt: o.filledAt ? new Date(o.filledAt).toISOString() : undefined,
  venue: isCryptoVenue(String(o.venue)) ? o.venue : undefined,
});

const toTradeDTO = (t: any): TradeDTO => ({
  id: String(t._id),
  symbol: t.symbol,
  side: t.side,
  quantity: t.quantity,
  currency: String(t.currency || 'USD').toUpperCase(),
  priceNative: Number(t.priceNative ?? t.price ?? 0),
  fxPair: t.fxPair || `${String(t.currency || 'USD').toUpperCase()}USD=X`,
  fxRate: Number(t.fxRate ?? 1),
  notionalNative: Number(t.notionalNative ?? Math.abs(t.quantity) * Number(t.priceNative ?? t.price ?? 0)),
  notionalUsd: Number(t.notionalUsd ?? Math.abs(t.quantity) * Number(t.priceNative ?? t.price ?? 0) * Number(t.fxRate ?? 1)),
  commission: t.commission,
  realizedPnl: t.realizedPnl,
  executedAt: new Date(t.executedAt).toISOString(),
  note: t.note ?? undefined,
  riskSizing: t.riskSizing ?? undefined,
  venue: isCryptoVenue(String(t.venue)) ? t.venue : undefined,
  price: t.price ?? undefined,
});

/**
 * The order action to perform atomically alongside the financial writes.
 *
 * `update` transitions an existing resting order from `open` to `filled`.
 * `create` inserts a new already-filled order document (market orders and
 * margin-call liquidations).
 */
type FillOrderAction =
  | { type: 'update'; orderId: string }
  | { type: 'create'; order: Record<string, unknown> };

/** Receipt and worker wakeup commit with the order, never after it. */
async function recordSubmission(submission: PaperSubmission, session: ClientSession): Promise<void> {
  await PaperSubmissionModel.create([submission], { session });
  const work = await PaperWorkModel.findOne({ userId: submission.userId }).session(session);
  const now = new Date();
  await PaperWorkModel.updateOne(
    { userId: submission.userId },
    {
      $set: {
        priority: 'high', reason: 'order_placed', updatedAt: now,
        ...(work?.status === 'claimed'
          ? { pendingWork: true }
          : { status: 'ready', pendingWork: false, nextCheckAt: now }),
      },
      $setOnInsert: { userId: submission.userId, attempts: 0 },
    },
    { upsert: true, session },
  );
}

type BracketPrices = {
  takeProfitPrice?: number;
  stopLossPrice?: number;
};

type FillGuard = {
  /** Version of the account used by the caller's affordability calculation. */
  ledgerVersion: number;
  affordability?: {
    side: engine.OrderSide;
    quantity: number;
    priceNative: number;
    fxRate: number;
    existingQty: number;
    buyingPower: number;
  };
  /** Actual venue whose BBO authorized this fill. */
  venue?: CryptoVenue;
  referenceDate?: Date;
  triggeredAt?: Date;
};

/**
 * Persist one fill as a single atomic, idempotent financial operation.
 *
 * Every read and write that participates in the fill — account cash, position
 * state, trade record, and order status — runs inside a single MongoDB
 * transaction.  If any write fails or a concurrent fill claims the same order
 * first, the entire transaction rolls back and no partial state is persisted.
 *
 * The caller's in-memory `account` is intentionally NOT mutated inside the
 * transaction.  The returned `FillResult` carries the new cash balance; callers
 * must apply it only after this function returns (i.e. after commit).
 *
 * `note` is the order's thesis, carried onto the execution record. Storing it on
 * the trade rather than joining back to the order at read time keeps History a
 * single query, and means a note edited afterwards belongs to the trade the user
 * is actually looking at — one order can produce several fills.
 */
async function executeFill(
  userId: string,
  account: PaperAccount,
  side: engine.OrderSide,
  symbol: string,
  assetType: engine.AssetType,
  currency: string,
  quantity: number,
  fillPriceNative: number,
  fxRate: number,
  note?: string,
  orderAction?: FillOrderAction,
  bracket?: BracketPrices,
  fillGuard?: FillGuard,
  submission?: PaperSubmission,
  fxQuote?: FxRateQuote,
): Promise<engine.FillResult> {
  const conn = await connectToDatabase();
  const session = await conn.startSession();

  try {
    let fillResult!: engine.FillResult;

    await session.withTransaction(async () => {
      if (submission) await recordSubmission(submission, session);
      // ── Reads inside the transaction ────────────────────────────────
      // Both the account balance and the position are read with the
      // transaction session.  This prevents two concurrent fills from both
      // calculating against the same stale state — MongoDB can detect the
      // write conflict and abort one.
      let filledOrderId: string | undefined;
      let filledOcoGroupId: string | undefined;
      let fillRiskSizing: RiskSizingMetadata | undefined;
      let fillVenue: CryptoVenue | undefined;

      // ── Order existence pre-check (inside transaction) ───────────────
      // If a concurrent evaluation or external cancellation already claimed
      // or changed this resting order, fail early with 'is no longer open'
      // before evaluating account concurrency or mutating financial state.
      if (orderAction?.type === 'update') {
        const existingOrder = await PaperOrderModel.findOne({ _id: orderAction.orderId, userId }).session(session).select('ocoGroupId riskSizing venue status');
        if (!existingOrder || existingOrder.status !== 'open') {
          throw new Error(`Order ${orderAction.orderId} is no longer open — aborting fill`);
        }
        filledOcoGroupId = existingOrder.ocoGroupId;
        fillRiskSizing = existingOrder.riskSizing;
        fillVenue = fillGuard?.venue ?? existingOrder.venue;
      }

      const accountDoc = await PaperAccountModel
        .findOne({ userId }).session(session);
      if (!accountDoc) throw new Error(`Paper account not found for ${userId}`);

      const currentLedgerVersion = Number(accountDoc.ledgerVersion ?? 0);
      if (fillGuard && currentLedgerVersion !== fillGuard.ledgerVersion) {
        throw new Error('Account changed while the order was being executed — please retry');
      }
      if (fillGuard?.affordability) {
        const guard = fillGuard.affordability;
        const afford = engine.canAfford(
          guard.side,
          guard.quantity,
          guard.priceNative,
          guard.buyingPower,
          guard.existingQty,
          guard.fxRate,
        );
        if (!afford.ok) throw new Error(afford.reason ?? 'Order is no longer affordable');
      }

      const posDoc = await PaperPositionModel
        .findOne({ userId, symbol }).session(session);

      const posState: engine.PositionState | null = posDoc
        ? { symbol, assetType, quantity: posDoc.quantity, currency: posDoc.currency, avgCostNative: posDoc.avgCostNative, costBasisUsd: posDoc.costBasisUsd }
        : null;

      // ── Pure calculation ────────────────────────────────────────────
      const signedDelta = side === 'buy' ? quantity : -quantity;
      fillResult = engine.applyFill(
        accountDoc.cash, posState, symbol, assetType, currency, signedDelta, fillPriceNative, fxRate,
      );

      // ── Order action (inside transaction) ───────────────────────────
      // For resting orders: conditional update with status:'open' guard.
      // If a concurrent fill already claimed this order, modifiedCount is 0
      // and we throw — rolling back the entire transaction.  This is the
      // idempotency barrier that prevents double-fills.
      if (orderAction?.type === 'update') {
        const effectiveFilledAt = fillGuard?.referenceDate ?? new Date();
        const res = await PaperOrderModel.updateOne(
          { _id: orderAction.orderId, userId, status: 'open' },
          {
            $set: {
              status: 'filled',
              filledPrice: fillPriceNative,
              filledQty: quantity,
              filledAt: effectiveFilledAt,
              executionCurrency: currency,
              executionFxRate: fxRate,
              filledUsdValue: quantity * fillPriceNative * fxRate,
              ...(fxQuote ? {
                executionFxSource: fxQuote.source,
                executionFxFallback: fxQuote.isFallback,
              } : {}),
              ...(fillVenue ? { venue: fillVenue } : {}),
              ...(fillGuard?.triggeredAt ? { triggeredAt: fillGuard.triggeredAt } : {}),
            },
          },
          { session },
        );
        if (res.modifiedCount !== 1) {
          throw new Error(`Order ${orderAction.orderId} is no longer open — aborting fill`);
        }
        filledOrderId = orderAction.orderId;
      } else if (orderAction?.type === 'create') {
        // Market orders and margin-call liquidations: the filled order
        // document is created inside the same transaction as the financial
        // writes so there is never a state where cash changed but the order
        // does not exist.
        const [createdOrder] = await PaperOrderModel.create([orderAction.order], { session });
        filledOrderId = createdOrder ? String(createdOrder._id) : undefined;
        fillRiskSizing = createdOrder?.riskSizing;
        fillVenue = createdOrder?.venue;
      }

      // ── Financial writes ────────────────────────────────────────────
      const accountFilter: Record<string, unknown> = { _id: accountDoc._id };
      if (currentLedgerVersion === 0) {
        // Existing v2 accounts may predate the concurrency field. The first
        // successful fill upgrades the document while remaining safe against
        // another writer trying to upgrade it at the same time.
        accountFilter.$or = [{ ledgerVersion: 0 }, { ledgerVersion: { $exists: false } }];
      } else {
        accountFilter.ledgerVersion = currentLedgerVersion;
      }
      const accountWrite = await PaperAccountModel.updateOne(
        accountFilter,
        { $set: { cash: fillResult.newCash }, $inc: { ledgerVersion: 1 } },
        { session },
      );
      if (accountWrite.modifiedCount !== 1) {
        throw new Error('Account changed while the order was being executed — retrying is required');
      }

      if (!fillResult.newPosition) {
        if (posDoc) await PaperPositionModel.deleteOne({ _id: posDoc._id }, { session });
      } else {
        await PaperPositionModel.updateOne(
          { userId, symbol },
          {
            $set: {
              assetType,
              quantity: fillResult.newPosition.quantity,
              currency: fillResult.newPosition.currency ?? currency,
              avgCostNative: fillResult.newPosition.avgCostNative ?? fillResult.newPosition.avgCost ?? fillPriceNative,
              costBasisUsd: fillResult.newPosition.costBasisUsd ?? Math.abs(fillResult.newPosition.quantity) * fillPriceNative * fxRate,
              updatedAt: new Date(),
            },
          },
          { upsert: true, session },
        );
      }

      await PaperTradeModel.create([{
        userId,
        symbol,
        side,
        quantity,
        currency,
        priceNative: fillPriceNative,
        fxPair: currency === 'USD' ? 'USDUSD' : `${currency}USD=X`,
        fxRate,
        fxSource: fxQuote?.source,
        fxFallback: fxQuote?.isFallback ?? false,
        notionalNative: quantity * fillPriceNative,
        notionalUsd: quantity * fillPriceNative * fxRate,
        commission: engine.COMMISSION,
        realizedPnl: fillResult.realizedPnl,
        executedAt: fillGuard?.referenceDate ?? new Date(),
        note,
        riskSizing: fillRiskSizing,
        venue: fillVenue,
      }], { session });

      // Brackets are native-price child orders. They are created in the same
      // transaction as the parent fill, so an attached stop can never appear
      // in the UI while the position it protects does not exist yet.
      if (bracket && filledOrderId && fillResult.newPosition && (bracket.takeProfitPrice || bracket.stopLossPrice)) {
        const ocoGroupId = `${filledOrderId}:oco`;
        const childSide: engine.OrderSide = side === 'buy' ? 'sell' : 'buy';
        const childOrders: Record<string, unknown>[] = [];
        if (bracket.takeProfitPrice) childOrders.push({
          userId, symbol, assetType, side: childSide, type: 'limit', quantity,
          currency, estimatedFxRate: fxRate, limitPrice: bracket.takeProfitPrice,
          timeInForce: 'gtc', status: 'open', parentOrderId: filledOrderId,
          ocoGroupId, reduceOnly: true, createdAt: new Date(),
          ...(fillVenue ? { venue: fillVenue } : {}),
        });
        if (bracket.stopLossPrice) childOrders.push({
          userId, symbol, assetType, side: childSide, type: 'stop', quantity,
          currency, estimatedFxRate: fxRate, stopPrice: bracket.stopLossPrice,
          timeInForce: 'gtc', status: 'open', parentOrderId: filledOrderId,
          ocoGroupId, reduceOnly: true, createdAt: new Date(),
          ...(fillVenue ? { venue: fillVenue } : {}),
        });
        if (childOrders.length > 0) await PaperOrderModel.insertMany(childOrders, { session });
      }

      // Take-profit and stop-loss children are OCO: the first fill cancels the
      // sibling before the transaction commits, preventing a double exit on a
      // fast market move.
      if (filledOcoGroupId && filledOrderId) {
        await PaperOrderModel.updateMany(
          { userId, ocoGroupId: filledOcoGroupId, status: 'open', _id: { $ne: filledOrderId } },
          { $set: { status: 'cancelled', reason: 'OCO sibling filled' } },
          { session },
        );
      }
    });

    // Only mutate the caller's in-memory state after successful commit.
    // If the transaction failed, the JS object stays untouched — no stale
    // cash balance leaking into subsequent operations.
    account.cash = fillResult.newCash;
    account.ledgerVersion = Number(account.ledgerVersion ?? 0) + 1;
    return fillResult;
  } finally {
    await session.endSession();
  }
}

/**
 * Value an account, optionally against a price map supplied by the caller.
 *
 * The cron builds one map for the whole tick and threads it down. That is not
 * only cheaper — it makes every account in a tick valued against the same
 * prices, where re-fetching per account (and, inside the liquidation loop
 * below, per iteration) meant an account could be valued against a market that
 * moved underneath it mid-decision.
 */
async function currentValuation(userId: string, account: PaperAccount, prices?: Record<string, number>) {
  const positions = await loadPositionStates(userId);
  const resolved =
    prices ?? (await getPricesForSymbols(positions.map((p) => ({ symbol: p.symbol, assetType: p.assetType }))));

  const currencies = Array.from(new Set(positions.map(p => p.currency ?? 'USD')));
  const fxRates = await getExchangeRates(currencies);

  return engine.valuePortfolio(account.cash, account.startingCash, positions, resolved, {}, fxRates);
}

export interface MarginCallOptions {
  /** Prices for the whole tick. Omitted → fetched per call, as before. */
  prices?: Record<string, number>;
  /**
   * Decide and log, but write nothing.
   *
   * The cron uses this for its first deploy. Until now `runMarginCall` was
   * unreachable for anyone without a resting order, so accounts have been
   * sitting over maintenance — possibly for weeks — with nothing enforcing it.
   * Turning enforcement on and liquidating them in the same breath would fire a
   * burst of forced sales with no warning, so the first release counts them
   * instead.
   */
  dryRun?: boolean;
  referenceDate?: Date;
  allowOffHours?: boolean;
}

// ── Margin-call liquidation ──────────────────────────────────────────────────
export async function runMarginCall(
  userId: string,
  account: PaperAccount,
  options: MarginCallOptions = {},
): Promise<{ liquidated: number }> {
  const leaseId = `${userId}:${Date.now()}:${randomUUID()}`;
  const leaseUntil = new Date(Date.now() + MARGIN_CALL_LEASE_MS);
  const leasedAccount = await PaperAccountModel.findOneAndUpdate(
    {
      _id: account._id,
      $or: [
        { marginCallLeaseUntil: { $exists: false } },
        { marginCallLeaseUntil: null },
        { marginCallLeaseUntil: { $lte: new Date() } },
      ],
    },
    { $set: { marginCallLeaseId: leaseId, marginCallLeaseUntil: leaseUntil } },
    { returnDocument: 'after' },
  );
  if (!leasedAccount) return { liquidated: 0 };

  // Use the freshly read cash value if another operation committed immediately
  // before the lease was acquired. The same document is updated by executeFill
  // below, so its in-memory cash remains current for the rest of this call.
  account.cash = leasedAccount.cash;
  account.ledgerVersion = Number(leasedAccount.ledgerVersion ?? 0);
  let liquidated = 0;

  try {
    for (let guard = 0; guard < 50; guard++) {
      const val = await currentValuation(userId, account, options.prices);
      if (val.missingPrices.length > 0) {
        // Never force-liquidate from a valuation that is using cost basis as a
        // quote fallback. Wait for a real quote instead of making a false
        // margin decision.
        console.warn(`[margin-call] skipped ${userId}; missing prices for ${val.missingPrices.join(', ')}`);
        break;
      }
      if (val.missingFxRates.length > 0) {
        console.warn(`[margin-call] skipped ${userId}; missing FX rates for ${val.missingFxRates.join(', ')}`);
        break;
      }
      if (!val.marginCall || val.positions.length === 0) break;

      if (options.dryRun) {
        console.warn(
          `[margin-call:dry-run] ${userId} equity ${val.equity} < maintenance ${val.maintenanceRequirement} ` +
            `on ${val.positions.length} position(s) — would liquidate`,
        );
        return { liquidated: 0 };
      }

      // Liquidate the largest unrealized loser whose market session is currently open.
      const isOffHoursAllowed =
        (process.env.NODE_ENV === 'test' && Boolean(options.allowOffHours)) ||
        (process.env.NODE_ENV !== 'production' && process.env.ALLOW_OFF_HOURS_PAPER_FILLS === 'true');
      const effectiveReferenceDate = process.env.NODE_ENV === 'test' ? options.referenceDate : undefined;

      const eligiblePositions = val.positions.filter((pos) => {
        if (pos.assetType === 'crypto' || isOffHoursAllowed) return true;
        const exchangeKey = exchangeForSymbol(pos.symbol, 'stock');
        const status = getMarketStatus(exchangeKey, effectiveReferenceDate);
        return status?.isOpen ?? false;
      });

      const worst = [...eligiblePositions].sort((a, b) => a.unrealizedPnl - b.unrealizedPnl)[0];
      if (!worst) break;
      const side: engine.OrderSide = worst.quantity > 0 ? 'sell' : 'buy';
      const qty = Math.abs(worst.quantity);
      const fillPriceNative = engine.computeFillPrice(side, 'market', worst.priceNative);
      const liquidationFx = await getExchangeRateQuote(worst.currency ?? 'USD', 'USD');
      const fxRate = liquidationFx.rate;
      try {
        await executeFill(userId, account, side, worst.symbol, worst.assetType, worst.currency ?? 'USD', qty, fillPriceNative, fxRate,
          undefined, {
            type: 'create',
            order: {
              userId, symbol: worst.symbol, assetType: worst.assetType, side,
              type: 'market', quantity: qty, timeInForce: 'gtc', status: 'filled',
              filledPrice: fillPriceNative, filledQty: qty,
              currency: worst.currency ?? 'USD', executionCurrency: worst.currency ?? 'USD', estimatedFxRate: fxRate,
              estimatedFxSource: liquidationFx.source,
              estimatedFxFallback: liquidationFx.isFallback,
              executionFxRate: fxRate, executionFxSource: liquidationFx.source,
              executionFxFallback: liquidationFx.isFallback,
              filledUsdValue: qty * fillPriceNative * fxRate,
              reason: 'Margin call liquidation', createdAt: new Date(), filledAt: new Date(),
            },
          },
          undefined,
          { ledgerVersion: Number(account.ledgerVersion ?? 0) },
          undefined,
          liquidationFx,
        );
        liquidated += 1;
      } catch (error) {
        // Another fill won the ledger-version race. Leave enforcement to the
        // next sweep; importantly, do not turn the already-successful user
        // order into a failed request or count a liquidation that did not land.
        if (String(error).includes('Account changed while')) {
          console.warn(`[margin-call] ${userId} changed during liquidation; retrying next sweep`);
          break;
        }
        throw error;
      }
    }

    // A forced sale is the most consequential thing that can happen to an
    // account. It belongs on the curve even if the last sample was seconds ago.
    if (liquidated > 0) await recordEquitySnapshot(userId, { force: true, prices: options.prices });

    return { liquidated };
  } finally {
    await PaperAccountModel.updateOne(
      { _id: account._id, marginCallLeaseId: leaseId },
      { $unset: { marginCallLeaseId: '', marginCallLeaseUntil: '' } },
    );
  }
}

// ── Evaluate resting limit/stop orders ───────────────────────────────────────
/**
 * Fill or expire this user's resting orders.
 *
 * No longer runs the margin call. It used to, as its last line, behind an early
 * return for "no open orders" — so an account with positions and no resting
 * order was never checked at all, and could sit under maintenance indefinitely
 * while the UI showed a margin-call banner and nothing happened. Margin is now
 * the caller's responsibility, unconditionally.
 */
export async function evaluateUserOpenOrders(
  userId: string,
  account?: PaperAccount,
  tickPrices?: Record<string, number>,
  options?: { referenceDate?: Date; allowOffHours?: boolean; quoteTimestamps?: Record<string, number> },
): Promise<void> {
  await connectToDatabase();
  let acct = account ?? (await getOrCreateAccount(userId));
  const open = await PaperOrderModel.find({ userId, status: 'open' }).sort({ createdAt: 1 });
  if (open.length === 0) return;

  const prices =
    tickPrices ?? (await getPricesForSymbols(open.map((o) => ({ symbol: o.symbol, assetType: o.assetType }))));
  const startOfTodayUTC = new Date();
  startOfTodayUTC.setUTCHours(0, 0, 0, 0);
  let filled = false;

  for (const order of open) {
    // Re-verify that the order is still open. An earlier iteration in this sweep
    // (such as an OCO sibling fill) may have already cancelled this order in MongoDB.
    const freshDoc = await PaperOrderModel.findById(order._id).select('status').lean();
    if (!freshDoc || (freshDoc as any).status !== 'open') continue;

    // Expire day orders placed before today.
    if (order.timeInForce === 'day' && order.createdAt < startOfTodayUTC) {
      order.status = 'cancelled';
      order.reason = 'Day order expired';
      await order.save();
      continue;
    }

    // Verify market session for equities: resting limit and stop orders only fill during active trading sessions.
    if (order.assetType !== 'crypto') {
      const exchangeKey = exchangeForSymbol(order.symbol, 'stock');
      const effectiveReferenceDate = process.env.NODE_ENV === 'test' ? options?.referenceDate : undefined;
      const status = getMarketStatus(exchangeKey, effectiveReferenceDate);
      const isOffHoursAllowed =
        (process.env.NODE_ENV === 'test' && Boolean(options?.allowOffHours)) ||
        (process.env.NODE_ENV !== 'production' && process.env.ALLOW_OFF_HOURS_PAPER_FILLS === 'true');

      // Fail-safe: if session status is unknown/null or exchange is closed, resting orders remain on the order book.
      if (!isOffHoursAllowed && (!status || !status.isOpen)) {
        continue;
      }

      // Stale quote protection: A resting order in an open session must not fill on quotes
      // whose freshness cannot be verified, that predate the order's placement, or that belong to a prior trading session.
      const quoteTime =
        (process.env.NODE_ENV === 'test' ? options?.quoteTimestamps?.[order.symbol] : undefined) ??
        getQuoteTimestamp(order.symbol);
      if (!isOffHoursAllowed) {
        if (!quoteTime || !Number.isFinite(quoteTime) || quoteTime <= 0) {
          // Freshness cannot be established: an equity order in an active session cannot fill without a verified timestamp
          continue;
        }

        const evalTime = effectiveReferenceDate?.getTime() ?? Date.now();

        // Future-dated quotes are invalid/malformed; reject prints stamped into the future
        if (quoteTime > evalTime + 5_000) {
          continue;
        }

        // Stale market data guard: during active trading, quotes older than 5 minutes relative to evaluation time are rejected
        const MAX_EQUITY_QUOTE_AGE_MS = 5 * 60_000;
        if (evalTime - quoteTime > MAX_EQUITY_QUOTE_AGE_MS) {
          continue;
        }

        if (status?.sessionOpenTime && quoteTime < status.sessionOpenTime.getTime()) {
          // Quote occurred in a previous session; wait for a print from the current session
          continue;
        }

        // Order placed during current session requires quote timestamp >= order creation time
        // A resting order placed at T_order cannot fill against prints that occurred before it existed
        const sessionOpenMs = status?.sessionOpenTime?.getTime() ?? 0;
        if (order.createdAt.getTime() >= sessionOpenMs && quoteTime < order.createdAt.getTime()) {
          continue;
        }
      }
    }

    let price = prices[order.symbol];
    let executionCurrency = order.currency;
    let quoteToOrderRate = 1.0;
    let quoteConversion: FxRateQuote | undefined;
    let fillVenue: CryptoVenue | undefined;
    if (order.assetType === 'crypto') {
      const orderVenue = isCryptoVenue(String(order.venue)) ? order.venue : 'auto';
      const quote = await getCryptoExecutionQuote({
        symbol: order.symbol,
        venue: orderVenue,
        side: order.side,
        quantity: order.quantity,
        fresh: true,
      });
      if (!quote) continue;
      executionCurrency = quote.quoteCurrency;
      if (executionCurrency !== order.currency) {
        try {
          quoteConversion = await getExchangeRateQuote(executionCurrency, order.currency);
          quoteToOrderRate = quoteConversion.rate;
        } catch {
          continue;
        }
      }
      // Trigger levels were entered in the order's original quote currency.
      // Compare like-for-like even if a venue now reports another quote.
      price = quote.executionPrice * quoteToOrderRate;
      fillVenue = quote.venue;
    }
    if (price == null) continue;

    // Persist triggered state for stop orders so they remain active limit/market orders across subsequent sweeps
    if (order.type === 'stop' && order.stopPrice != null && !order.triggeredAt) {
      const isStopHit = order.side === 'buy' ? price >= order.stopPrice : price <= order.stopPrice;
      if (isStopHit) {
        const triggerTime = options?.referenceDate ?? new Date();
        const updatedDoc = await PaperOrderModel.findOneAndUpdate(
          {
            _id: order._id,
            status: 'open',
            $or: [{ triggeredAt: { $exists: false } }, { triggeredAt: null }],
          },
          { $set: { triggeredAt: triggerTime } },
          { returnDocument: 'after' }
        );
        if (updatedDoc) {
          order.triggeredAt = updatedDoc.triggeredAt;
        } else {
          // A concurrent worker or prior evaluation already updated or filled the order
          const refreshed = await PaperOrderModel.findById(order._id).select('status triggeredAt').lean();
          if (!refreshed || (refreshed as any).status !== 'open') continue;
          order.triggeredAt = (refreshed as any).triggeredAt;
        }
      }
    }

    if (!engine.shouldFill(order.type, order.side, price, order.limitPrice, order.stopPrice, order.triggeredAt)) continue;

    const val = await currentValuation(userId, acct, tickPrices);
    if (val.missingPrices.length > 0) continue;
    if (val.missingFxRates.length > 0) continue;
    const existing = val.positions.find((p) => p.symbol === order.symbol)?.quantity ?? 0;
    const fillPriceInOrderCurrency = engine.computeFillPrice(
      order.side,
      order.type,
      price,
      order.limitPrice,
      order.stopPrice,
    );
    const fillPriceNative = fillPriceInOrderCurrency / quoteToOrderRate;
    let executionFx: FxRateQuote;
    try {
       executionFx = await getExchangeRateQuote(executionCurrency, 'USD');
    } catch {
       // if we can't get the FX rate right now, we just skip evaluating this order on this tick
       continue;
    }
    const fxRate = executionFx.rate;
    const recordedFx: FxRateQuote = quoteConversion?.isFallback && !executionFx.isFallback
      ? { ...executionFx, source: 'cross', isFallback: true }
      : executionFx;

    if (order.reduceOnly && (existing === 0 || Math.sign(order.side === 'buy' ? order.quantity : -order.quantity) === Math.sign(existing))) {
      order.status = 'cancelled';
      order.reason = 'Reduce-only order has no position to close';
      await order.save();
      continue;
    }
    const fillQuantity = order.reduceOnly ? Math.min(order.quantity, Math.abs(existing)) : order.quantity;
    const afford = engine.canAfford(order.side, fillQuantity, fillPriceNative, val.buyingPower, existing, fxRate);

    if (!afford.ok) {
      order.status = 'rejected';
      order.reason = afford.reason;
      await order.save();
      continue;
    }

    // The thesis was written when the order was placed, which for a resting
    // order may have been days ago and on a different device. Carrying it
    // forward is the whole reason it lives on the order document.
    try {
      await executeFill(userId, acct, order.side, order.symbol, order.assetType, executionCurrency,
        fillQuantity, fillPriceNative, fxRate, order.thesis,
        { type: 'update', orderId: String(order._id) },
        {
          takeProfitPrice: order.takeProfitPrice == null ? undefined : order.takeProfitPrice / quoteToOrderRate,
          stopLossPrice: order.stopLossPrice == null ? undefined : order.stopLossPrice / quoteToOrderRate,
        },
        {
          ledgerVersion: Number(acct.ledgerVersion ?? 0),
          affordability: {
            side: order.side,
            quantity: fillQuantity,
            priceNative: fillPriceNative,
            fxRate,
            existingQty: existing,
            buyingPower: val.buyingPower,
          },
          venue: fillVenue,
          referenceDate: options?.referenceDate,
          triggeredAt: order.triggeredAt,
        },
        undefined,
        recordedFx,
      );
      filled = true;
    } catch (err: any) {
      if (err?.message?.includes('is no longer open')) {
        // Safe OCO or external cancellation race: skip gracefully
        continue;
      }
      if (err?.message?.includes('Account changed while the order was being executed')) {
        // A concurrent evaluation or user trade committed.
        // Check if this order was already filled or cancelled by the competing worker.
        const refreshed = await PaperOrderModel.findById(order._id).select('status').lean();
        if (!refreshed || (refreshed as any).status !== 'open') {
          continue;
        }
        // If order remains open, refresh account so subsequent order evaluations use latest ledger version
        acct = await getOrCreateAccount(userId);
        continue;
      }
      throw err;
    }
  }

  // A resting order filling is the one event a user was not watching for, so the
  // curve should show exactly where it landed.
  if (filled) await recordEquitySnapshot(userId, { force: true, prices: tickPrices });
}

// ── Public operations (called by server actions / inngest) ───────────────────
export async function placeOrderForUser(
  userId: string,
  input: OrderSubmissionInput,
): Promise<{ ok: true; receipt: OrderReceipt; replayed: boolean } | { ok: false; error: string }> {
  let identity: ReturnType<typeof submissionIdentity>;
  try {
    identity = submissionIdentity(userId, input);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid order request' };
  }
  await connectToDatabase();
  const readReceipt = async () => {
    const existing = await PaperSubmissionModel.findById(identity._id).lean();
    if (!existing) return null;
    if (existing.fingerprint !== identity.fingerprint) {
      return { ok: false as const, error: 'This request ID was already used for different order details.' };
    }
    return {
      ok: true as const,
      receipt: { requestId: existing.requestId, orderId: existing.orderId },
      replayed: true,
    };
  };
  const prior = await readReceipt();
  if (prior) return prior;
  // Rate-limit only new submissions. A retry of a committed request must still
  // receive its authoritative receipt even after the account reaches its
  // request ceiling.
  if (await isPaperOrderRateLimited(userId)) {
    return { ok: false, error: 'Too many order requests. Please wait a minute and try again.' };
  }
  const submission: PaperSubmission = {
    ...identity, userId, requestId: input.requestId,
    orderId: new Types.ObjectId().toHexString(), createdAt: new Date(),
  };
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await placeOrderOnce(userId, input, submission);
      if (!result.ok) return (await readReceipt()) ?? result;
      return { ok: true, receipt: { requestId: submission.requestId, orderId: submission.orderId }, replayed: false };
    } catch (error: any) {
      // Recover both a concurrent duplicate and a failure after commit. A receipt
      // cannot exist unless all financial writes and the worker wakeup committed.
      const committed = await readReceipt();
      if (committed) return committed;

      const isConcurrencyConflict =
        error?.message?.includes('Account changed while the order was being') ||
        error?.code === 112 ||
        (typeof error?.hasErrorLabel === 'function' && error.hasErrorLabel('TransientTransactionError'));

      if (isConcurrencyConflict && attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 20 * attempt));
        continue;
      }
      throw error;
    }
  }
  return { ok: false, error: 'Order placement timed out after concurrent attempts. Please retry.' };
}

async function placeOrderOnce(userId: string, input: PlaceOrderInput, submission: PaperSubmission): Promise<EngineResult> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Order details required' };
  const raw = input as Partial<PlaceOrderInput>;
  if (raw.assetType !== 'stock' && raw.assetType !== 'crypto') return { ok: false, error: 'Asset type required' };
  const assetType = raw.assetType;
  const canonical = engine.canonicalPaperSymbol(String(raw.symbol ?? ''), assetType);
  const parsedSymbol = parseSymbol(canonical);
  if ('error' in parsedSymbol) return { ok: false, error: parsedSymbol.error };
  if (raw.side !== 'buy' && raw.side !== 'sell') return { ok: false, error: 'Order side required' };
  if (raw.type !== 'market' && raw.type !== 'limit' && raw.type !== 'stop') return { ok: false, error: 'Order type required' };
  if (raw.timeInForce !== undefined && raw.timeInForce !== 'day' && raw.timeInForce !== 'gtc') {
    return { ok: false, error: 'Invalid time in force' };
  }
  if (raw.venue !== undefined && raw.venue !== 'auto' && !isCryptoVenue(String(raw.venue))) {
    return { ok: false, error: 'Invalid execution venue' };
  }

  const symbol = parsedSymbol.value;
  const side = raw.side;
  const orderType = raw.type;
  const quantity = Number(raw.quantity);
  if (!Number.isFinite(quantity) || !(quantity > 0) || quantity > 1_000_000_000) {
    return { ok: false, error: 'Quantity must be a positive finite number.' };
  }

  const tif = raw.timeInForce ?? 'gtc';
  const takeProfitPrice = raw.takeProfitPrice == null ? undefined : Number(raw.takeProfitPrice);
  const stopLossPrice = raw.stopLossPrice == null ? undefined : Number(raw.stopLossPrice);
  if (takeProfitPrice != null && (!Number.isFinite(takeProfitPrice) || takeProfitPrice <= 0)) {
    return { ok: false, error: 'Take-profit price must be positive' };
  }
  if (stopLossPrice != null && (!Number.isFinite(stopLossPrice) || stopLossPrice <= 0)) {
    return { ok: false, error: 'Stop-loss price must be positive' };
  }
  // Normalized here, not at the action boundary: the engine is also reachable
  // from the cron and from tests, and the length cap has to hold on every path.
  const thesis = engine.normalizeNote(raw.thesis);
  await connectToDatabase();
  const account = await getOrCreateAccount(userId);
  let live: number | null = null;
  let currency = 'USD';
  let executedVenue: CryptoVenue | undefined;

  if (assetType === 'crypto') {
    const cryptoQuote = await getCryptoExecutionQuote({
      symbol,
      venue: raw.venue ?? 'auto',
      side,
      quantity: orderType === 'market' ? quantity : undefined,
      fresh: true,
    });
    if (!cryptoQuote || cryptoQuote.executionPrice <= 0) {
      if (raw.venue && raw.venue !== 'auto') {
        const detail = orderType === 'market' ? 'is unavailable or lacks enough visible liquidity' : 'is currently unavailable';
        return { ok: false, error: `Execution venue ${String(raw.venue).toUpperCase()} ${detail} for ${symbol}` };
      }
      const detail = orderType === 'market' ? 'with enough visible liquidity is available' : 'is available';
      return { ok: false, error: `No authoritative market quote ${detail} for ${symbol}` };
    }
    live = cryptoQuote.executionPrice;
    // Keep the venue's native quote currency. The FX layer resolves stablecoin
    // quotes from live markets, so a depeg is reflected in execution and P&L.
    currency = cryptoQuote.quoteCurrency;
    executedVenue = cryptoQuote.venue;
  } else {
    // For equities: verify the venue is in regular trading session when placing an immediate market order.
    // Market orders require immediate liquidity, while Limit and Stop orders can rest on the book.
    if (orderType === 'market') {
      const exchangeKey = exchangeForSymbol(symbol, 'stock');
      const effectiveReferenceDate = process.env.NODE_ENV === 'test' ? input.referenceDate : undefined;
      const status = getMarketStatus(exchangeKey, effectiveReferenceDate);
      const isOffHoursAllowed =
        (process.env.NODE_ENV === 'test' && Boolean(input.allowOffHours)) ||
        (process.env.NODE_ENV !== 'production' && process.env.ALLOW_OFF_HOURS_PAPER_FILLS === 'true');

      // Fail-safe: if session status is unknown/null or exchange is closed, immediate market orders are blocked
      if (!isOffHoursAllowed && (!status || !status.isOpen)) {
        const detail = status ? `(${status.detail} on ${exchangeKey})` : `(Unknown session status for ${exchangeKey})`;
        return {
          ok: false,
          error: `Market is currently closed or session status is unknown for ${symbol} ${detail}. Market orders execute immediately and require active trading sessions. Use a Limit order instead to queue on the order book.`,
        };
      }
    }

    try {
      const quote = await getStockQuote(symbol);
      if (quote?.price) {
        const normalized = normalizeQuote(quote.price, quote.currency);
        live = normalized.priceNative;
        currency = normalized.accountingCurrency;
      }
    } catch {
      live = null;
    }
  }

  if (live == null || !Number.isFinite(live) || live <= 0) {
    return { ok: false, error: `No live price for ${symbol}` };
  }

  let fxQuote: FxRateQuote;
  try {
     fxQuote = await getExchangeRateQuote(currency, 'USD');
  } catch {
     return { ok: false, error: 'FX rate unavailable for ' + currency };
  }
  const fxRate = fxQuote.rate;

  const bracketReference = orderType === 'limit'
    ? Number(raw.limitPrice)
    : orderType === 'stop'
      ? Number(raw.stopPrice)
      : live;
  if (takeProfitPrice != null && (side === 'buy' ? takeProfitPrice <= bracketReference : takeProfitPrice >= bracketReference)) {
    return { ok: false, error: 'Take-profit must be above the entry for a buy and below it for a sell' };
  }
  if (stopLossPrice != null && (side === 'buy' ? stopLossPrice >= bracketReference : stopLossPrice <= bracketReference)) {
    return { ok: false, error: 'Stop-loss must be below the entry for a buy and above it for a sell' };
  }

  const val = await currentValuation(userId, account);
  if (val.missingPrices.length > 0) {
    return { ok: false, error: 'A current price is unavailable for one of your positions. Try again shortly.' };
  }
  if (val.missingFxRates.length > 0) {
    return { ok: false, error: `FX rate unavailable for ${val.missingFxRates.join(', ')}` };
  }
  const existing = val.positions.find((p) => p.symbol === symbol)?.quantity ?? 0;
  let riskSizing: RiskSizingMetadata | undefined;
  if (raw.riskSizing != null) {
    const supplied = raw.riskSizing;
    if (existing !== 0 && Math.sign(existing) !== (side === 'buy' ? 1 : -1)) {
      return { ok: false, error: 'Risk sizing is available only for new positions and same-direction additions.' };
    }
    if (stopLossPrice == null) return { ok: false, error: 'Risk sizing requires a stop-loss.' };
    const mode = supplied.mode;
    const riskValue = mode === 'risk_percent' ? Number(supplied.riskPercent) : Number(supplied.riskBudgetUsd);
    if (mode !== 'risk_dollars' && mode !== 'risk_percent') return { ok: false, error: 'Invalid risk sizing mode.' };
    const riskEntryPrice = orderType === 'market'
      ? engine.computeFillPrice(side, 'market', live)
      : bracketReference;
    const calculated = calculateRiskSize({
      mode, value: riskValue, equityUsd: val.equity,
      entryPriceNative: riskEntryPrice, stopPriceNative: stopLossPrice,
      fxRate, assetType, side, buyingPowerUsd: val.buyingPower,
      commissionPerFillUsd: engine.COMMISSION,
    });
    if (!calculated || Math.abs(calculated.quantity - quantity) > 1e-8) {
      return { ok: false, error: 'Risk-sized quantity is stale. Review the current price and try again.' };
    }
    if (!calculated.affordable) return { ok: false, error: 'Risk-sized order exceeds available buying power.' };
    riskSizing = {
      ...calculated, mode, riskPercent: mode === 'risk_percent' ? riskValue : undefined,
      entryPriceNative: riskEntryPrice, stopPriceNative: stopLossPrice, fxRate,
    };
  }

  if (orderType === 'market') {
    const fillPriceNative = engine.computeFillPrice(side, 'market', live);
    const afford = engine.canAfford(side, quantity, fillPriceNative, val.buyingPower, existing, fxRate);
    if (!afford.ok) return { ok: false, error: afford.reason! };
    await executeFill(userId, account, side, symbol, assetType, currency, quantity, fillPriceNative, fxRate,
      thesis, {
        type: 'create',
        order: {
          _id: submission.orderId,
          userId, symbol, assetType, side, type: 'market',
          quantity, currency, estimatedFxRate: fxRate,
          executionCurrency: currency,
          estimatedFxSource: fxQuote.source, estimatedFxFallback: fxQuote.isFallback,
          executionFxRate: fxRate, executionFxSource: fxQuote.source,
          executionFxFallback: fxQuote.isFallback,
          filledUsdValue: quantity * fillPriceNative * fxRate,
          estimatedUsdValue: quantity * fillPriceNative * fxRate, timeInForce: tif, status: 'filled', filledPrice: fillPriceNative,
          filledQty: quantity, takeProfitPrice, stopLossPrice, thesis, riskSizing, venue: executedVenue, createdAt: new Date(), filledAt: new Date(),
        },
      },
      { takeProfitPrice, stopLossPrice },
      {
        ledgerVersion: Number(account.ledgerVersion ?? 0),
        affordability: {
          side,
          quantity,
          priceNative: fillPriceNative,
          fxRate,
          existingQty: existing,
          buyingPower: val.buyingPower,
        },
      },
      submission,
      fxQuote,
    );
    await recordEquitySnapshot(userId, { force: true });
    await runMarginCall(userId, account);
    await enqueueAccountWork(userId, 'order_placed', 'high', 0);
    return { ok: true };
  }

  // limit / stop
  const limitPrice = raw.limitPrice == null ? undefined : Number(raw.limitPrice);
  const stopPrice = raw.stopPrice == null ? undefined : Number(raw.stopPrice);
  if (orderType === 'limit') {
    if (limitPrice == null || !Number.isFinite(limitPrice) || !(limitPrice > 0) || limitPrice > 1e12) {
      return { ok: false, error: 'Limit price required' };
    }
  }
  if (orderType === 'stop') {
    if (stopPrice == null || !Number.isFinite(stopPrice) || !(stopPrice > 0) || stopPrice > 1e12) {
      return { ok: false, error: 'Stop price required' };
    }
  }

  if (takeProfitPrice != null && stopLossPrice != null && takeProfitPrice === stopLossPrice) {
    return { ok: false, error: 'Take-profit and stop-loss prices must be different' };
  }

  const refPrice = limitPrice ?? stopPrice ?? live;
  const afford = engine.canAfford(side, quantity, refPrice, val.buyingPower, existing, fxRate);
  if (!afford.ok) return { ok: false, error: afford.reason! };

  // Reserve a new ledger version while creating a resting order. The order
  // itself does not consume cash, but tying its creation to the account token
  // prevents a reset racing with this request from deleting the account and
  // then having the old request recreate an order afterwards.
  const connection = await connectToDatabase();
  const session = await connection.startSession();
  const expectedLedgerVersion = Number(account.ledgerVersion ?? 0);
  try {
    await session.withTransaction(async () => {
      await recordSubmission(submission, session);
      const current = await PaperAccountModel.findOne({ _id: account._id }).session(session);
      if (!current || Number(current.ledgerVersion ?? 0) !== expectedLedgerVersion) {
        throw new Error('Account changed while the order was being placed — please retry');
      }
      const versionFilter: Record<string, unknown> = { _id: account._id };
      if (expectedLedgerVersion === 0) {
        versionFilter.$or = [{ ledgerVersion: 0 }, { ledgerVersion: { $exists: false } }];
      } else {
        versionFilter.ledgerVersion = expectedLedgerVersion;
      }
      const versionWrite = await PaperAccountModel.updateOne(
        versionFilter,
        { $inc: { ledgerVersion: 1 } },
        { session },
      );
      if (versionWrite.modifiedCount !== 1) throw new Error('Account changed while the order was being placed — please retry');
      await PaperOrderModel.create([{
        _id: submission.orderId,
        userId, symbol, assetType, side, type: orderType, quantity,
        currency, estimatedFxRate: fxRate,
        estimatedFxSource: fxQuote.source, estimatedFxFallback: fxQuote.isFallback,
        estimatedUsdValue: quantity * refPrice * fxRate,
        limitPrice, stopPrice, timeInForce: tif, status: 'open',
        takeProfitPrice,
        stopLossPrice,
        thesis, riskSizing, venue: executedVenue, createdAt: new Date(),
      }], { session });
    });
    account.ledgerVersion = expectedLedgerVersion + 1;
  } finally {
    await session.endSession();
  }

  // A limit order may already be marketable — try to fill immediately if session is open.
  try {
    await evaluateUserOpenOrders(userId, account, undefined, {
      referenceDate: input.referenceDate,
      allowOffHours: input.allowOffHours,
    });
  } catch (error) {
    // The order was committed successfully; a competing fill only means this
    // request's immediate evaluation lost the version race. The worker will
    // evaluate the still-open order on its next sweep.
    if (!String(error).includes('Account changed while')) throw error;
    console.warn(`[paper-trading] ${userId} order evaluation deferred after a concurrent ledger update`);
  }
  // Explicit, because `evaluateUserOpenOrders` no longer does it. If that call
  // filled something, the resulting exposure has to be checked here or a
  // marketable limit order becomes a way to open a position past maintenance
  // and have nobody notice.
  await runMarginCall(userId, account);
  await enqueueAccountWork(userId, 'order_placed', 'high', 0);
  return { ok: true };
}

export async function cancelOrderForUser(userId: string, orderId: string): Promise<EngineResult> {
  await connectToDatabase();
  const order = await PaperOrderModel.findOne({ _id: orderId, userId, status: 'open' });
  if (!order) return { ok: false, error: 'Open order not found' };
  order.status = 'cancelled';
  order.reason = 'Cancelled by user';
  await order.save();
  return { ok: true };
}

/**
 * Write or clear a trade's journal note.
 *
 * Returns the note as stored, so the caller renders exactly what the server
 * kept rather than what the user typed — they differ whenever the input was
 * over-long or whitespace-padded.
 *
 * Scoped `{ _id, userId }` like `deleteAlertForUser`: a guessed trade id from
 * another account matches nothing and is reported as not found, which is also
 * the honest answer — that trade does not exist as far as this user is
 * concerned.
 */
export async function annotateTradeForUser(
  userId: string,
  tradeId: string,
  note: unknown,
): Promise<EngineResult & { note?: string }> {
  await connectToDatabase();

  const normalized = engine.normalizeNote(note);

  // A cleared note is `$unset`, not `''`. Absence is what "no note" means
  // everywhere else, and an empty string would render as an annotated trade
  // holding nothing.
  const update = normalized === undefined ? { $unset: { note: '' } } : { $set: { note: normalized } };

  let result;
  try {
    result = await PaperTradeModel.updateOne({ _id: tradeId, userId }, update);
  } catch {
    // A malformed id is a cast error, not a server fault. Same answer as a
    // valid id belonging to someone else.
    return { ok: false, error: 'Trade not found' };
  }

  if (result.matchedCount === 0) return { ok: false, error: 'Trade not found' };
  return { ok: true, note: normalized };
}

export async function resetAccountForUser(userId: string): Promise<EngineResult> {
  const conn = await connectToDatabase();
  const session = await conn.startSession();
  const timestamp = new Date();

  try {
    await session.withTransaction(async () => {
      // Reset is a ledger operation, not four independent clean-up jobs. A
      // concurrent fill either commits before this transaction or conflicts
      // with it; it can never resurrect a position after the reset commits.
      await PaperPositionModel.deleteMany({ userId }, { session });
      await PaperOrderModel.deleteMany({ userId }, { session });
      await PaperTradeModel.deleteMany({ userId }, { session });
      await PaperEquityPointModel.deleteMany({ userId }, { session });

      await PaperAccountModel.updateOne(
        { userId },
        {
          $set: {
            cash: engine.STARTING_CASH,
            startingCash: engine.STARTING_CASH,
            accountingVersion: 2,
          },
          // $inc creates ledgerVersion for a brand-new account; keeping it out
          // of $setOnInsert avoids two update operators targeting one path.
          $setOnInsert: { createdAt: timestamp },
          $inc: { resetCount: 1, ledgerVersion: 1 },
        },
        { upsert: true, session },
      );

      const day = engine.utcDayKey(timestamp.getTime());
      await PaperEquityPointModel.create([{
        userId,
        equity: engine.STARTING_CASH,
        cash: engine.STARTING_CASH,
        timestamp,
        kind: 'intraday',
      }], { session });
      await PaperEquityPointModel.updateOne(
        { userId, day, kind: 'daily' },
        { $set: { equity: engine.STARTING_CASH, cash: engine.STARTING_CASH, timestamp } },
        { upsert: true, session },
      );
    });
  } finally {
    await session.endSession();
  }

  // A reset deletes every fill and position, making the account ineligible for
  // the active-trader leaderboard until it trades again.
  const { removeFromLeaderboard } = await import('../redis/leaderboard.ts');
  await removeFromLeaderboard(userId);
  return { ok: true };
}

export async function buildSnapshot(userId: string): Promise<PortfolioSnapshot> {
  await connectToDatabase();
  const account = await getOrCreateAccount(userId);
  const positions = await loadPositionStates(userId);

  // Richer quotes (price + today's % change) for display valuation.
  const quotes = await getQuotesForSymbols(positions.map((p) => ({ symbol: p.symbol, assetType: p.assetType })));
  const prices: Record<string, number> = {};
  const dayChange: Record<string, number> = {};
  for (const [sym, q] of Object.entries(quotes)) { prices[sym] = q.price; dayChange[sym] = q.changePercent; }

  // Need FX rates for positions and open orders
  const openOrders = await PaperOrderModel.find({ userId, status: 'open' }).sort({ createdAt: -1 }).lean();

  const currencies = new Set<string>();
  positions.forEach(p => currencies.add(p.currency ?? 'USD'));
  openOrders.forEach(o => currencies.add(o.currency ?? 'USD'));
  const fxRates = await getExchangeRates(Array.from(currencies));

  const valuation = engine.valuePortfolio(account.cash, account.startingCash, positions, prices, dayChange, fxRates);

  // No equity sample is written here. Reading a page is not a state change, and
  // doing it on every load was the single largest source of points — which then
  // evicted the real history under the old per-user cap. Samples now come from
  // the cron and from fills, both of which are actual events.

  const now = Date.now();
  const since24h = new Date(now - 24 * 3600 * 1000);
  const [recentTrades, tradeTotalsRows, dailyPoints, intradayPoints, recentlyFilled, previousClose] = await Promise.all([
    PaperTradeModel.find({ userId }).sort({ executedAt: -1 }).limit(50).lean(),
    // Aggregate in MongoDB so a snapshot returns one small totals row rather
    // than transferring and retaining the user's lifetime trade ledger every
    // 30 seconds. Opening fills (zero realized P&L) remain neither wins nor
    // losses, matching engine.computeStats exactly.
    PaperTradeModel.aggregate([
      { $match: { userId } },
      {
        $group: {
          _id: null,
          realizedTotal: { $sum: { $ifNull: ['$realizedPnl', 0] } },
          totalCommission: { $sum: { $ifNull: ['$commission', 0] } },
          grossProfit: {
            $sum: { $cond: [{ $gt: [{ $ifNull: ['$realizedPnl', 0] }, 0] }, { $ifNull: ['$realizedPnl', 0] }, 0] },
          },
          grossLoss: {
            $sum: { $cond: [{ $lt: [{ $ifNull: ['$realizedPnl', 0] }, 0] }, { $multiply: [{ $ifNull: ['$realizedPnl', 0] }, -1] }, 0] },
          },
          wins: { $sum: { $cond: [{ $gt: [{ $ifNull: ['$realizedPnl', 0] }, 0] }, 1, 0] } },
          losses: { $sum: { $cond: [{ $lt: [{ $ifNull: ['$realizedPnl', 0] }, 0] }, 1, 0] } },
          tradeCount: { $sum: 1 },
          bestTrade: {
            $max: { $cond: [{ $ne: [{ $ifNull: ['$realizedPnl', 0] }, 0] }, { $ifNull: ['$realizedPnl', 0] }, null] },
          },
          worstTrade: {
            $min: { $cond: [{ $ne: [{ $ifNull: ['$realizedPnl', 0] }, 0] }, { $ifNull: ['$realizedPnl', 0] }, null] },
          },
        },
      },
    ]),
    // Daily history is kept indefinitely. Intraday history is intentionally
    // bounded by the retention/pruning job and queried separately so a large
    // daily history cannot evict recent chart data.
    PaperEquityPointModel.find({ userId, kind: 'daily' }).sort({ timestamp: 1 }).select('equity timestamp').lean(),
    PaperEquityPointModel.find({
      userId,
      kind: 'intraday',
      timestamp: { $gte: new Date(now - INTRADAY_RETENTION_MS) },
    }).sort({ timestamp: 1 }).limit(MAX_INTRADAY_POINTS).select('equity timestamp').lean(),
    PaperOrderModel.find({ userId, status: 'filled', type: { $in: ['limit', 'stop'] }, filledAt: { $gte: since24h } })
      .sort({ filledAt: -1 }).lean(),
    previousDailyClose(userId, now),
  ]);

  const series: EquityPoint[] = [...dailyPoints, ...intradayPoints]
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .map((p: any) => ({ t: new Date(p.timestamp).getTime(), equity: p.equity }));

  const totals = tradeTotalsRows[0] ?? {
    realizedTotal: 0,
    totalCommission: 0,
    grossProfit: 0,
    grossLoss: 0,
    wins: 0,
    losses: 0,
    tradeCount: 0,
    bestTrade: null,
    worstTrade: null,
  };
  const stats = engine.computeStatsFromTotals(totals);

  // Drawdown is measured over the whole stored series; the chart gets a thinned
  // copy. Doing it the other way round would let a downsample drop the very
  // trough that defines the answer.
  const drawdown = engine.computeDrawdown(series);
  const today = engine.todayPnl(valuation.equity, previousClose, account.startingCash);

  return {
    authenticated: true,
    valuation,
    openOrders: (openOrders as any[]).map(toOrderDTO),
    recentTrades: (recentTrades as any[]).map(toTradeDTO),
    equityCurve: engine.downsampleEquitySeries(series, CHART_POINTS),
    stats,
    drawdown,
    todayPnl: today.amount,
    todayPnlPercent: today.percent,
    recentlyFilledOrders: (recentlyFilled as any[]).map(toOrderDTO),
    fxRates,
    hasAcknowledgedSimulatedRisk: Boolean(account.hasAcknowledgedSimulatedRisk),
  };
}

/**
 * Every trade this user has ever made, oldest first.
 *
 * Separate from `buildSnapshot`'s `recentTrades`, which is capped at 50 — an
 * export built from the snapshot would silently hand back a truncated file and
 * look complete. Oldest-first because a journal reads forwards, unlike the
 * History tab, which reads backwards.
 */
export async function exportTradesForUser(userId: string): Promise<TradeDTO[]> {
  await connectToDatabase();

  const trades = await PaperTradeModel.find({ userId })
    .sort({ executedAt: 1 })
    .select('symbol side quantity price priceNative currency fxPair fxRate notionalNative notionalUsd commission realizedPnl executedAt note riskSizing venue')
    .lean();

  return (trades as any[]).map(toTradeDTO);
}

export interface RankedPaperAccount {
  userId: string;
  rank: number;
  name: string;
  equity: number;
  totalReturnPercent: number;
}

export async function getLeaderboard(
  currentUserId: string | null,
  requestedLimit = 50,
): Promise<RankedPaperAccount[]> {
  void currentUserId;
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(10_000, Math.max(1, Math.floor(requestedLimit)))
    : 50;
  const mongoose = await connectToDatabase();
  const { getTopLeaderboard: redisLeaderboard } = await import('../redis/leaderboard.ts');
  const cachedTop = await redisLeaderboard(limit);

  // ── Eligible population: MongoDB is the source of truth ──────────────────
  // A trader enters after a filled order or while holding an open position.
  // Redis only stores the scores for that population; it never decides who is
  // eligible to appear.
  const [allAccounts, tradedUserIds, positionedUserIds, redisRows] = await Promise.all([
    PaperAccountModel.find().select('userId cash startingCash').lean(),
    PaperTradeModel.distinct('userId'),
    PaperPositionModel.distinct('userId'),
    Promise.resolve(cachedTop),
  ]);

  const activeUserIds = new Set([
    ...tradedUserIds.map(String),
    ...positionedUserIds.map(String),
  ]);
  const activeAccounts = (allAccounts as any[]).filter((account) => activeUserIds.has(String(account.userId)));
  const db = mongoose.connection.db;
  const eligibleUserIds = new Set<string>();
  if (db && activeAccounts.length > 0) {
    const filters = activeAccounts.flatMap((account) => {
      const userId = String(account.userId);
      const clauses: Record<string, unknown>[] = [{ id: userId }];
      if (mongoose.Types.ObjectId.isValid(userId)) clauses.push({ _id: new mongoose.Types.ObjectId(userId) });
      return clauses;
    });
    const users = await db.collection('user').find(
      { $or: filters }, { projection: { _id: 1, id: 1 } },
    ).toArray();
    for (const user of users) {
      if (user.id) eligibleUserIds.add(String(user.id));
      if (user._id) eligibleUserIds.add(String(user._id));
    }
  }
  const accounts = activeAccounts.filter((account) => eligibleUserIds.has(String(account.userId)));
  if (accounts.length === 0) {
    const { removeFromLeaderboard } = await import('../redis/leaderboard.ts');
    await Promise.all(redisRows.map((row) => removeFromLeaderboard(row.userId)));
    return [];
  }

  const accountUserIds = new Set((accounts as any[]).map((a) => String(a.userId)));
  const activeRedisRows = redisRows
    .filter((row) => accountUserIds.has(row.userId))
    .sort((a, b) => b.score - a.score || a.userId.localeCompare(b.userId));
  const inactiveCachedUserIds = redisRows
    .filter((row) => !accountUserIds.has(row.userId))
    .map((row) => row.userId);
  if (inactiveCachedUserIds.length > 0) {
    const { removeFromLeaderboard } = await import('../redis/leaderboard.ts');
    await Promise.all(inactiveCachedUserIds.map(removeFromLeaderboard));
  }
  const cachedUserIds = new Set(activeRedisRows.map((r) => r.userId));
  const cacheCoversEveryActiveAccount =
    accounts.length <= limit &&
    activeRedisRows.length === accounts.length &&
    [...accountUserIds].every((userId) => cachedUserIds.has(userId));

  if (cacheCoversEveryActiveAccount) {
    const nameById = new Map<string, string>();

    try {
      const db = mongoose.connection.db;
      if (db) {
        const userFilters = activeRedisRows.flatMap((row) => {
          const clauses: Record<string, unknown>[] = [{ id: row.userId }];
          if (mongoose.Types.ObjectId.isValid(row.userId)) {
            clauses.push({ _id: new mongoose.Types.ObjectId(row.userId) });
          }
          return clauses;
        });

        const users = await db
          .collection('user')
          .find({ $or: userFilters }, {
            projection: { name: 1, id: 1 }
          })
          .toArray();

        for (const u of users) {
          const name = typeof u.name === 'string' && u.name.trim() ? u.name : 'Trader';
          if (u._id) nameById.set(String(u._id), name);
          if (u.id) nameById.set(String(u.id), name);
        }
      }
    } catch {
      /* metadata is best-effort */
    }

    return activeRedisRows.map((r, i) => ({
        userId: r.userId,
        rank: i + 1,
        name: nameById.get(r.userId) || 'Trader',
        equity: engine.STARTING_CASH * (1 + (r.score / 100)),
        totalReturnPercent: r.score,
      }));
  }

  // ── Cache miss: value the eligible database population, then repair Redis ──
  const allPositions = await PaperPositionModel.find({ userId: { $in: [...accountUserIds] } }).lean();

  const positionsByUser = new Map<string, engine.PositionState[]>();
  for (const p of allPositions as any[]) {
    const list = positionsByUser.get(p.userId) ?? [];
    const avgCostNative = Number(p.avgCostNative ?? p.avgCost ?? 0);
    list.push({
      symbol: String(p.symbol), assetType: p.assetType, quantity: p.quantity,
      currency: String(p.currency || 'USD').toUpperCase(), avgCostNative,
      costBasisUsd: Number(p.costBasisUsd ?? Math.abs(p.quantity) * avgCostNative),
    });
    positionsByUser.set(p.userId, list);
  }

  const prices = await getPricesForSymbols(
    (allPositions as any[]).map((p) => ({ symbol: String(p.symbol), assetType: p.assetType })),
  );

  const nameById = new Map<string, string>();

  try {
    const db = mongoose.connection.db;
    if (db) {
      const userFilters = [...accountUserIds].flatMap((userId) => {
        const clauses: Record<string, unknown>[] = [{ id: userId }];
        if (mongoose.Types.ObjectId.isValid(userId)) {
          clauses.push({ _id: new mongoose.Types.ObjectId(userId) });
        }
        return clauses;
      });
      const users = await db.collection('user').find({ $or: userFilters }, {
        projection: { name: 1, id: 1 }
      }).toArray();
      for (const u of users) {
        const name = typeof u.name === 'string' && u.name.trim() ? u.name : 'Trader';
        if (u.id) nameById.set(String(u.id), name);
        if (u._id) nameById.set(String(u._id), name);
      }
    }
  } catch {
    /* names are best-effort */
  }

  const rows = await Promise.all((accounts as any[]).map(async (a) => {
    const userPositions = positionsByUser.get(a.userId) ?? [];
    const fxRates = await getExchangeRates([...new Set(userPositions.map((p) => p.currency ?? 'USD'))]);
    const val = engine.valuePortfolio(a.cash, a.startingCash, userPositions, prices, {}, fxRates);
    return {
      userId: a.userId as string,
      name: nameById.get(a.userId) || 'Trader',
      equity: val.equity,
      totalReturnPercent: val.totalReturnPercent,
    };
  }));

  rows.sort((a, b) => b.totalReturnPercent - a.totalReturnPercent || a.userId.localeCompare(b.userId));

  // Repair a cold or partial cache so the next request can take the fast path.
  // `updateLeaderboardScore` is fail-open, so an unavailable Redis instance
  // cannot make the authoritative MongoDB leaderboard unavailable.
  const { updateLeaderboardScore } = await import('../redis/leaderboard.ts');
  await Promise.all(rows.map((row) => updateLeaderboardScore(row.userId, row.totalReturnPercent)));

  return rows.slice(0, limit).map((r, i) => ({
      userId: r.userId,
      rank: i + 1,
      name: r.name,
      equity: r.equity,
      totalReturnPercent: r.totalReturnPercent,
    }));
}

/**
 * Resolve a trader identifier which can be a full 24-character ObjectId,
 * a short identifier (e.g. "trd_64581399"), or a username slug.
 */
export async function recordEquitySnapshot(
  userId: string,
  options: { force?: boolean; prices?: Record<string, number> } = {},
): Promise<void> {
  await connectToDatabase();
  const account = await getOrCreateAccount(userId);
  const positions = await loadPositionStates(userId);
  const prices =
    options.prices ??
    (await getPricesForSymbols(positions.map((p) => ({ symbol: p.symbol, assetType: p.assetType }))));
  const fxRates = await getExchangeRates([...new Set(positions.map((p) => p.currency ?? 'USD'))]);
  const val = engine.valuePortfolio(account.cash, account.startingCash, positions, prices, {}, fxRates);
  if (val.missingFxRates.length > 0) return;
  await recordEquityPoint(userId, val.equity, account.cash, { force: options.force });
}

/**
 * Everything the per-minute tick needs to know before it starts.
 *
 * The population is every user with a position *or* a resting order — the set
 * whose equity can move, whose orders can fill, or who can be margin-called.
 * Not every account: `/trade` creates one for every visitor, and an account
 * holding nothing has equity equal to its cash and cannot change between ticks,
 * so sampling it on every worker tick is pure waste.
 *
 * This replaces `userIdsWithOpenOrders`, which enumerated resting orders only.
 * That was the root of the margin bug: a leveraged buy-and-hold account has no
 * resting orders, so the cron never saw it, never checked its maintenance
 * margin and never sampled its equity.
 */
export async function loadActiveTickState(): Promise<{
  userIds: string[];
  symbols: { symbol: string; assetType: engine.AssetType }[];
}> {
  await connectToDatabase();

  const [positions, openOrders] = await Promise.all([
    PaperPositionModel.find().select('userId symbol assetType').lean(),
    PaperOrderModel.find({ status: 'open' }).select('userId symbol assetType').lean(),
  ]);

  const userIds = new Set<string>();
  const symbols = new Map<string, { symbol: string; assetType: engine.AssetType }>();

  for (const row of [...(positions as any[]), ...(openOrders as any[])]) {
    userIds.add(String(row.userId));
    const symbol = String(row.symbol);
    if (!symbols.has(symbol)) symbols.set(symbol, { symbol, assetType: row.assetType });
  }

  return { userIds: [...userIds], symbols: [...symbols.values()] };
}

export async function loadTickStateForUsers(targetUserIds: string[]): Promise<{
  symbols: { symbol: string; assetType: engine.AssetType }[];
}> {
  await connectToDatabase();

  const [positions, openOrders] = await Promise.all([
    PaperPositionModel.find({ userId: { $in: targetUserIds } }).select('symbol assetType').lean(),
    PaperOrderModel.find({ userId: { $in: targetUserIds }, status: 'open' }).select('symbol assetType').lean(),
  ]);

  const symbols = new Map<string, { symbol: string; assetType: engine.AssetType }>();

  for (const row of [...(positions as any[]), ...(openOrders as any[])]) {
    const symbol = String(row.symbol);
    if (!symbols.has(symbol)) symbols.set(symbol, { symbol, assetType: row.assetType });
  }

  return { symbols: [...symbols.values()] };
}

export interface SweepAccountResult {
  userId: string;
  liquidated: number;
  hasOrders: boolean;
  positions: { assetType: string }[];
  marginRisk: MarginRisk;
  /** Total return percent vs starting cash, for leaderboard updates. */
  totalReturnPercent: number;
  error?: boolean;
}

/**
 * Process one chunk of accounts against a tick's price map.
 *
 * Each account is isolated: one that throws — a corrupt position, an upstream
 * hiccup — must not take the rest of the chunk with it, because the next thing
 * in the chunk might be a margin call that matters.
 */
export async function sweepAccounts(
  userIds: string[],
  prices: Record<string, number>,
  options: { dryRun?: boolean } = {},
): Promise<{ swept: number; liquidated: number; errors: number; results: SweepAccountResult[] }> {
  await connectToDatabase();

  let liquidated = 0;
  let errors = 0;
  const results: SweepAccountResult[] = [];

  for (const userId of userIds) {
    try {
      const account = await getOrCreateAccount(userId);
      await evaluateUserOpenOrders(userId, account, prices);
      const margin = await runMarginCall(userId, account, { prices, dryRun: options.dryRun });
      liquidated += margin.liquidated;

      // Load positions once and reuse below — avoids the 3 separate
      // loadPositionStates() calls that existed before (inside
      // recordEquitySnapshot, currentValuation, and the result push).
      const positions = await loadPositionStates(userId);
      const fxRates = await getExchangeRates([...new Set(positions.map((p) => p.currency ?? 'USD'))]);
      const val = engine.valuePortfolio(account.cash, account.startingCash, positions, prices, {}, fxRates);
      if (val.missingFxRates.length === 0) {
        await recordEquityPoint(userId, val.equity, account.cash);
      }

      const hasOrders = await PaperOrderModel.exists({ userId, status: 'open' }) !== null;
      const marginUsage = val.equity > 0 ? val.maintenanceRequirement / val.equity : 0;
      const marginRisk: MarginRisk = (val.marginCall || marginUsage >= 0.9) ? 'high' : 'normal';

      results.push({
        userId,
        liquidated: margin.liquidated,
        hasOrders,
        positions,
        marginRisk,
        totalReturnPercent: val.totalReturnPercent,
      });
    } catch (error) {
      errors += 1;
      console.error(`[paper-trading] sweep failed for ${userId}`, error);
      results.push({
        userId,
        liquidated: 0,
        hasOrders: false,
        positions: [],
        marginRisk: 'normal',
        totalReturnPercent: 0,
        error: true,
      });
    }
  }

  return { swept: userIds.length, liquidated, errors, results };
}

/**
 * Puts an account into the work queue atomically.
 * Called immediately after a user places an order or when the session watcher wakes an account.
 */
export async function enqueueAccountWork(
  userId: string,
  reason: string,
  priority: 'high' | 'normal' = 'normal',
  delayMs = 0,
): Promise<void> {
  await connectToDatabase();
  const nextCheckAt = new Date(Date.now() + delayMs);

  // 1. Atomically try to set pendingWork while claimed.
  //    If modifiedCount > 0, the document is claimed — worker owns the transition.
  const pending = await PaperWorkModel.updateOne(
    { userId, status: 'claimed' },
    {
      $set: {
        pendingWork: true,
        priority,
        reason,
        updatedAt: new Date(),
      },
    },
  );

  if (pending.modifiedCount > 0) {
    // Worker will see pendingWork after it marks DONE and re-queue immediately.
    // Do NOT touch needsWork — account is actively being processed.
    return;
  }

  // 2. Not claimed — safe to set ready.
  //    The filter { status: { $ne: 'claimed' } } makes this atomic:
  //    if the worker claims between step 1 and step 2, this update finds nothing
  //    (status is now 'claimed'), and the worker's existing claim is safe.
  await PaperWorkModel.updateOne(
    { userId, status: { $ne: 'claimed' } },
    {
      $set: {
        status: 'ready',
        priority,
        reason,
        nextCheckAt,
        pendingWork: false,
        updatedAt: new Date(),
      },
      $setOnInsert: { userId, attempts: 0 },
    },
    { upsert: true },
  );
  // PaperAccount.needsWork is a diagnostic field only — PaperWork.status is
  // the authoritative routing signal used by the worker. Removed the redundant
  // updateOne here to save one DB write per order placement.
}

/**
 * Calculates the next schedule time for a swept account and places it in the right queue state.
 */
export async function recalcAndSchedule(
  userId: string,
  positions: { assetType: string }[],
  hasOrders: boolean,
  marginRisk: MarginRisk,
): Promise<void> {
  const delayMs = nextCheckDelay(hasOrders, positions, marginRisk);

  if (delayMs === null) {
    // Market closed, no orders → account goes idle until session watcher wakes it
    await PaperAccountModel.updateOne({ userId }, { $set: { needsWork: false } });
    await PaperWorkModel.updateOne(
      { userId },
      {
        $set: {
          status: 'done',
          pendingWork: false,
          updatedAt: new Date(),
        },
      },
    );
    return;
  }

  // Re-queue with correct delay
  await PaperWorkModel.updateOne(
    { userId },
    {
      $set: {
        status: 'ready',
        nextCheckAt: new Date(Date.now() + delayMs),
        pendingWork: false,
        attempts: 0,
        updatedAt: new Date(),
      },
    },
  );
}
