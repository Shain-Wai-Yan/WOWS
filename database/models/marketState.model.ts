import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';
const { Schema, model, models } = mongoose;

/**
 * Persisted last-seen prices for the alert gate.
 *
 * The paper-trading-worker's alert gate needs to know whether a price has
 * crossed an alert threshold since the last check. Storing previous prices
 * in-process (a Map<string, number>) works but is lost on every restart,
 * which would cause incorrect "no crossing" decisions right after a redeploy.
 *
 * This collection is the durable equivalent. The alert gate writes current
 * prices here after each check, so the next check can compare correctly even
 * after a worker restart or Northflank redeploy.
 *
 * One document per symbol. Written via bulkWrite upsert after each alert-gate
 * run — cheap, since alert symbols are a small set (typically < 100).
 */
export interface MarketState extends Document {
  symbol:     string;
  lastPrice:  number;
  updatedAt:  Date;
}

const MarketStateSchema = new Schema<MarketState>(
  {
    symbol:    { type: String, required: true, unique: true, index: true },
    lastPrice: { type: Number, required: true },
    updatedAt: { type: Date, default: Date.now, required: true },
  },
  { timestamps: false },
);
MarketStateSchema.plugin(backupWriteGuardPlugin);

export const MarketStateModel: Model<MarketState> =
  (models?.MarketState as Model<MarketState>) ||
  model<MarketState>('MarketState', MarketStateSchema);
