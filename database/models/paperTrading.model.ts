import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';
const { Schema, model, models } = mongoose;
import { TRADE_NOTE_MAX_LENGTH } from '../../lib/paper-trading/engine.ts';
import type { AssetType, OrderSide, OrderType, TimeInForce } from '../../lib/paper-trading/engine.ts';
import type { RiskSizingMetadata } from '../../lib/paper-trading/risk-sizing.ts';
import { HISTORICAL_CRYPTO_VENUES, type CryptoVenue } from '../../lib/market-engine/types.ts';

/**
 * The note cap expressed in UTF-16 units, which is the unit Mongoose's
 * `maxlength` actually counts.
 *
 * `normalizeNote` caps at 500 **code points**. A note of 500 emoji is therefore
 * valid and 1000 units long, and a `maxlength: 500` rejected it — turning a
 * legal note into a `ValidationError` inside `PaperTradeModel.create`, which in
 * the market-order path runs *after* cash and the position have already been
 * written. Doubling is a hard upper bound: an astral code point is exactly two
 * UTF-16 units and everything else is one, so this can never reject input the
 * pure cap already allowed. The real enforcement is `normalizeNote`; this is
 * only a backstop against a path that forgets to call it.
 */
const NOTE_MAXLENGTH_UTF16 = TRADE_NOTE_MAX_LENGTH * 2;

// ── Account ──────────────────────────────────────────────────────────────────
export interface PaperAccount extends Document {
  userId: string;
  cash: number;
  startingCash: number;
  resetCount: number;
  accountingVersion?: number;
  /** Optimistic concurrency token for every financial ledger mutation. */
  ledgerVersion?: number;
  createdAt: Date;
  /** Short lease preventing two workers from liquidating the same account. */
  marginCallLeaseId?: string;
  marginCallLeaseUntil?: Date;
  /**
   * Convenience/diagnostic flag — kept in sync with PaperWork.status by the
   * worker and enqueueAccountWork(). The authoritative source of whether an
   * account has pending work is PaperWork.status + nextCheckAt. This field
   * exists for observability (MongoDB Compass, admin queries) and is never used
   * by the worker to make routing decisions.
   */
  needsWork: boolean;
  /** Explicit first-trade user acknowledgement of simulated risk and non-brokerage status. */
  hasAcknowledgedSimulatedRisk?: boolean;
  acknowledgedSimulatedRiskAt?: Date;

  // Option C Core-Satellite Sleeve Allocations
  /** Core buy-and-hold sleeve balance ($7,000 baseline target). */
  coreBalance?: number;
  /** Tactical automated bot sleeve equity ($3,000 baseline target). */
  botEquity?: number;
  /** Target core allocation ratio (default: 0.70 for 70%). */
  targetCoreRatio?: number;
  /** Target tactical bot allocation ratio (default: 0.30 for 30%). */
  targetTacticalRatio?: number;
  /** Dynamic drift band tolerance threshold (default: 0.05 for +-5% drift band). */
  driftBandTolerance?: number;
  /** Macro regime defensive status: true when BTC closes below 200D/50W SMA. */
  isMacroDefensive?: boolean;
}

const PaperAccountSchema = new Schema<PaperAccount>(
  {
    userId:       { type: String, required: true, unique: true, index: true },
    cash:         { type: Number, required: true },
    startingCash: { type: Number, required: true },
  resetCount:   { type: Number, default: 0 },
  accountingVersion: { type: Number, default: 2 },
  ledgerVersion: { type: Number, default: 0 },
    createdAt:    { type: Date, default: Date.now },
    marginCallLeaseId: { type: String },
    marginCallLeaseUntil: { type: Date, index: true },
    needsWork:    { type: Boolean, default: false, index: true },
    hasAcknowledgedSimulatedRisk: { type: Boolean, default: false },
    acknowledgedSimulatedRiskAt: { type: Date },

    // Option C Core-Satellite Fields
    coreBalance:         { type: Number, default: 7000 },
    botEquity:           { type: Number, default: 3000 },
    targetCoreRatio:     { type: Number, default: 0.70 },
    targetTacticalRatio: { type: Number, default: 0.30 },
    driftBandTolerance:  { type: Number, default: 0.05 },
    isMacroDefensive:    { type: Boolean, default: false },
  },
  { timestamps: false }
);
PaperAccountSchema.plugin(backupWriteGuardPlugin);

export const PaperAccountModel: Model<PaperAccount> =
  (models?.PaperAccount as Model<PaperAccount>) || model<PaperAccount>('PaperAccount', PaperAccountSchema);

// ── Position ─────────────────────────────────────────────────────────────────
export interface PaperPosition extends Document {
  userId: string;
  symbol: string;
  assetType: AssetType;
  quantity: number; // signed; negative = short
  currency: string;
  avgCostNative: number;
  costBasisUsd: number;
  /** Legacy field retained for reading pre-v2 documents. */
  avgCost?: number;
  updatedAt: Date;
}

const PaperPositionSchema = new Schema<PaperPosition>(
  {
    userId: { type: String, required: true, index: true },
    symbol: { type: String, required: true, uppercase: true, trim: true },
    assetType: { type: String, enum: ['stock', 'crypto'], default: 'stock' },
    quantity: { type: Number, required: true },
    currency: { type: String, required: true, default: 'USD' },
    avgCostNative: { type: Number, required: true },
    costBasisUsd: { type: Number, required: true, default: 0 },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);
PaperPositionSchema.plugin(backupWriteGuardPlugin);
PaperPositionSchema.index({ userId: 1, symbol: 1 }, { unique: true });

export const PaperPositionModel: Model<PaperPosition> =
  (models?.PaperPosition as Model<PaperPosition>) || model<PaperPosition>('PaperPosition', PaperPositionSchema);

// ── Order ────────────────────────────────────────────────────────────────────
export type OrderStatus = 'open' | 'filled' | 'cancelled' | 'rejected';

export interface PaperOrder extends Document {
  userId: string;
  symbol: string;
  assetType: AssetType;
  side: OrderSide;
  type: OrderType;
  quantity: number; // positive magnitude
  /** Currency in which the user entered limit/stop/bracket prices. */
  currency: string;
  /** Currency of the venue quote used for the fill; absent while open. */
  executionCurrency?: string;
  estimatedFxRate: number;
  estimatedFxSource?: string;
  estimatedFxFallback?: boolean;
  estimatedUsdValue?: number;
  executionFxRate?: number;
  executionFxSource?: string;
  executionFxFallback?: boolean;
  filledUsdValue?: number;
  takeProfitPrice?: number;
  stopLossPrice?: number;
  parentOrderId?: string;
  ocoGroupId?: string;
  reduceOnly?: boolean;
  limitPrice?: number;
  stopPrice?: number;
  timeInForce: TimeInForce;
  status: OrderStatus;
  filledPrice?: number;
  filledQty?: number;
  reason?: string;
  /**
   * Why the user placed it, captured on the ticket.
   *
   * It lives on the order and not only on the resulting trade because a resting
   * limit or stop can fill minutes or days after it was written — by then the
   * reasoning is gone, and asking for it at fill time is impossible when the
   * cron is what filled it. Copied onto each `PaperTrade` the order produces.
   */
  thesis?: string;
  riskSizing?: RiskSizingMetadata;
  venue?: CryptoVenue;
  createdAt: Date;
  filledAt?: Date;
  triggeredAt?: Date;
}

const PaperOrderSchema = new Schema<PaperOrder>(
  {
    userId: { type: String, required: true, index: true },
    symbol: { type: String, required: true, uppercase: true, trim: true },
    assetType: { type: String, enum: ['stock', 'crypto'], default: 'stock' },
    side: { type: String, enum: ['buy', 'sell'], required: true },
    type: { type: String, enum: ['market', 'limit', 'stop'], required: true },
    quantity: { type: Number, required: true },
    currency: { type: String, required: true, default: 'USD' },
    executionCurrency: { type: String },
    estimatedFxRate: { type: Number, required: true, default: 1.0 },
    estimatedFxSource: { type: String },
    estimatedFxFallback: { type: Boolean, default: false },
    estimatedUsdValue: { type: Number },
    executionFxRate: { type: Number },
    executionFxSource: { type: String },
    executionFxFallback: { type: Boolean, default: false },
    filledUsdValue: { type: Number },
    takeProfitPrice: { type: Number },
    stopLossPrice: { type: Number },
    parentOrderId: { type: Schema.Types.ObjectId, ref: 'PaperOrder' },
    ocoGroupId: { type: String, index: true },
    reduceOnly: { type: Boolean, default: false },
    limitPrice: { type: Number },
    stopPrice: { type: Number },
    timeInForce: { type: String, enum: ['day', 'gtc'], default: 'gtc' },
    status: { type: String, enum: ['open', 'filled', 'cancelled', 'rejected'], default: 'open', index: true },
    filledPrice: { type: Number },
    filledQty: { type: Number },
    reason: { type: String },
    thesis: { type: String, maxlength: NOTE_MAXLENGTH_UTF16, trim: true },
    riskSizing: { type: Schema.Types.Mixed },
    venue: { type: String, enum: HISTORICAL_CRYPTO_VENUES },
    createdAt: { type: Date, default: Date.now },
    filledAt: { type: Date },
    triggeredAt: { type: Date },
  },
  { timestamps: false }
);
PaperOrderSchema.plugin(backupWriteGuardPlugin);
PaperOrderSchema.index({ userId: 1, status: 1 });
PaperOrderSchema.index({ userId: 1, status: 1, createdAt: -1 });
PaperOrderSchema.index({ userId: 1, status: 1, type: 1, filledAt: -1 });

export const PaperOrderModel: Model<PaperOrder> =
  (models?.PaperOrder as Model<PaperOrder>) || model<PaperOrder>('PaperOrder', PaperOrderSchema);

// ── Trade (execution history) ────────────────────────────────────────────────
/**
 * The execution facts are immutable — quantity, price, commission and realized
 * P&L are what happened and are never rewritten. `note` is the one exception:
 * it is the trader's own commentary, seeded from the order's thesis at fill time
 * and editable afterwards from the History tab, because the most useful thing
 * you can say about a trade is often only obvious once it is closed.
 */
export interface PaperTrade extends Document {
  userId: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  currency: string;
  priceNative: number;
  fxPair: string;
  fxRate: number;
  fxSource?: string;
  fxFallback?: boolean;
  notionalNative: number;
  notionalUsd: number;
  /** Legacy field retained for reading pre-v2 documents. */
  price?: number;
  commission: number;
  realizedPnl: number;
  executedAt: Date;
  note?: string;
  riskSizing?: RiskSizingMetadata;
  venue?: CryptoVenue;
}

const PaperTradeSchema = new Schema<PaperTrade>(
  {
    userId: { type: String, required: true, index: true },
    symbol: { type: String, required: true, uppercase: true, trim: true },
    side: { type: String, enum: ['buy', 'sell'], required: true },
    quantity: { type: Number, required: true },
    currency: { type: String, required: true, default: 'USD' },
    priceNative: { type: Number },
    price: { type: Number },
    fxPair: { type: String, required: true, default: 'USDUSD' },
    fxRate: { type: Number, required: true, default: 1.0 },
    fxSource: { type: String },
    fxFallback: { type: Boolean, default: false },
    notionalNative: { type: Number, required: true, default: 0 },
    notionalUsd: { type: Number, required: true, default: 0 },
    commission: { type: Number, default: 0 },
    realizedPnl: { type: Number, default: 0 },
    executedAt: { type: Date, default: Date.now },
    note: { type: String, maxlength: NOTE_MAXLENGTH_UTF16, trim: true },
    riskSizing: { type: Schema.Types.Mixed },
    venue: { type: String, enum: HISTORICAL_CRYPTO_VENUES },
  },
  { timestamps: false }
);
PaperTradeSchema.plugin(backupWriteGuardPlugin);
PaperTradeSchema.index({ userId: 1, executedAt: -1 });

export const PaperTradeModel: Model<PaperTrade> =
  (models?.PaperTrade as Model<PaperTrade>) || model<PaperTrade>('PaperTrade', PaperTradeSchema);

// ── Equity history (for the performance curve) ───────────────────────────────
/**
 * Two series in one collection, distinguished by `kind`.
 *
 * `intraday` samples are dense and short-lived — they draw the recent shape of
 * the curve and are swept after a week. `daily` is one row per UTC day, kept
 * indefinitely, and is what makes max drawdown and the 1M/All ranges possible:
 * a year of them is 365 rows, which is nothing.
 *
 * The split exists because the previous single series was capped at 500 rows
 * per user, which at a one-minute sample is about eight hours. Every question
 * worth asking of an equity curve — worst drawdown, return this month, what
 * yesterday closed at — was unanswerable, and "Today's P&L" quietly answered a
 * different question instead.
 *
 * One collection rather than two: the read path wants a single sorted series,
 * and the account-deletion cascade in `profile.actions.ts` already knows about
 * this model and would need editing for another.
 */
export type EquityPointKind = 'intraday' | 'daily';

export interface PaperEquityPoint extends Document {
  userId: string;
  equity: number;
  cash: number;
  timestamp: Date;
  kind: EquityPointKind;
  /** `YYYY-MM-DD` (UTC). Set on `daily` rows only — it is their identity. */
  day?: string;
}

const PaperEquityPointSchema = new Schema<PaperEquityPoint>(
  {
    userId: { type: String, required: true, index: true },
    equity: { type: Number, required: true },
    cash: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now },
    kind: { type: String, enum: ['intraday', 'daily'], default: 'intraday', required: true },
    day: { type: String },
  },
  { timestamps: false }
);
PaperEquityPointSchema.plugin(backupWriteGuardPlugin);
PaperEquityPointSchema.index({ userId: 1, timestamp: 1 });
PaperEquityPointSchema.index({ userId: 1, kind: 1, timestamp: 1 });
// Partial and unique: one daily close per user per day, upserted in place, with
// intraday rows (which have no `day`) excluded rather than colliding on null.
PaperEquityPointSchema.index(
  { userId: 1, day: 1 },
  { unique: true, partialFilterExpression: { kind: 'daily' } },
);
// Serves the global intraday sweep, which deletes by age across all users.
PaperEquityPointSchema.index({ kind: 1, timestamp: 1 });

export const PaperEquityPointModel: Model<PaperEquityPoint> =
  (models?.PaperEquityPoint as Model<PaperEquityPoint>) ||
  model<PaperEquityPoint>('PaperEquityPoint', PaperEquityPointSchema);
