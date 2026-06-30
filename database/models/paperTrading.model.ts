import { Schema, model, models, type Document, type Model } from 'mongoose';
import type { AssetType, OrderSide, OrderType, TimeInForce } from '@/lib/paper-trading/engine';

// ── Account ──────────────────────────────────────────────────────────────────
export interface PaperAccount extends Document {
  userId: string;
  cash: number;
  startingCash: number;
  resetCount: number;
  createdAt: Date;
}

const PaperAccountSchema = new Schema<PaperAccount>(
  {
    userId: { type: String, required: true, unique: true, index: true },
    cash: { type: Number, required: true },
    startingCash: { type: Number, required: true },
    resetCount: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

export const PaperAccountModel: Model<PaperAccount> =
  (models?.PaperAccount as Model<PaperAccount>) || model<PaperAccount>('PaperAccount', PaperAccountSchema);

// ── Position ─────────────────────────────────────────────────────────────────
export interface PaperPosition extends Document {
  userId: string;
  symbol: string;
  assetType: AssetType;
  quantity: number; // signed; negative = short
  avgCost: number;
  updatedAt: Date;
}

const PaperPositionSchema = new Schema<PaperPosition>(
  {
    userId: { type: String, required: true, index: true },
    symbol: { type: String, required: true, uppercase: true, trim: true },
    assetType: { type: String, enum: ['stock', 'crypto'], default: 'stock' },
    quantity: { type: Number, required: true },
    avgCost: { type: Number, required: true },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);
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
  limitPrice?: number;
  stopPrice?: number;
  timeInForce: TimeInForce;
  status: OrderStatus;
  filledPrice?: number;
  filledQty?: number;
  reason?: string;
  createdAt: Date;
  filledAt?: Date;
}

const PaperOrderSchema = new Schema<PaperOrder>(
  {
    userId: { type: String, required: true, index: true },
    symbol: { type: String, required: true, uppercase: true, trim: true },
    assetType: { type: String, enum: ['stock', 'crypto'], default: 'stock' },
    side: { type: String, enum: ['buy', 'sell'], required: true },
    type: { type: String, enum: ['market', 'limit', 'stop'], required: true },
    quantity: { type: Number, required: true },
    limitPrice: { type: Number },
    stopPrice: { type: Number },
    timeInForce: { type: String, enum: ['day', 'gtc'], default: 'gtc' },
    status: { type: String, enum: ['open', 'filled', 'cancelled', 'rejected'], default: 'open', index: true },
    filledPrice: { type: Number },
    filledQty: { type: Number },
    reason: { type: String },
    createdAt: { type: Date, default: Date.now },
    filledAt: { type: Date },
  },
  { timestamps: false }
);
PaperOrderSchema.index({ userId: 1, status: 1 });

export const PaperOrderModel: Model<PaperOrder> =
  (models?.PaperOrder as Model<PaperOrder>) || model<PaperOrder>('PaperOrder', PaperOrderSchema);

// ── Trade (immutable execution history) ──────────────────────────────────────
export interface PaperTrade extends Document {
  userId: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  price: number;
  commission: number;
  realizedPnl: number;
  executedAt: Date;
}

const PaperTradeSchema = new Schema<PaperTrade>(
  {
    userId: { type: String, required: true, index: true },
    symbol: { type: String, required: true, uppercase: true, trim: true },
    side: { type: String, enum: ['buy', 'sell'], required: true },
    quantity: { type: Number, required: true },
    price: { type: Number, required: true },
    commission: { type: Number, default: 0 },
    realizedPnl: { type: Number, default: 0 },
    executedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

export const PaperTradeModel: Model<PaperTrade> =
  (models?.PaperTrade as Model<PaperTrade>) || model<PaperTrade>('PaperTrade', PaperTradeSchema);

// ── Equity history (for the performance curve) ───────────────────────────────
export interface PaperEquityPoint extends Document {
  userId: string;
  equity: number;
  cash: number;
  timestamp: Date;
}

const PaperEquityPointSchema = new Schema<PaperEquityPoint>(
  {
    userId: { type: String, required: true, index: true },
    equity: { type: Number, required: true },
    cash: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false }
);
PaperEquityPointSchema.index({ userId: 1, timestamp: 1 });

export const PaperEquityPointModel: Model<PaperEquityPoint> =
  (models?.PaperEquityPoint as Model<PaperEquityPoint>) ||
  model<PaperEquityPoint>('PaperEquityPoint', PaperEquityPointSchema);
