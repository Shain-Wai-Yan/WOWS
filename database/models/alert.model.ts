import { Schema, model, models, type Document, type Model } from 'mongoose';

export type AlertCondition = 'above' | 'below';
export type AlertStatus = 'active' | 'triggered' | 'cancelled';

export interface PriceAlert extends Document {
  userId: string;
  symbol: string;
  company: string;
  assetType: 'stock' | 'crypto';
  condition: AlertCondition;
  threshold: number;
  status: AlertStatus;
  /** Price that actually tripped it — kept so the UI can show what happened, not just that it did. */
  triggeredPrice?: number;
  triggeredAt?: Date;
  notifiedAt?: Date;
  createdAt: Date;
}

const AlertSchema = new Schema<PriceAlert>(
  {
    userId: { type: String, required: true, index: true },
    symbol: { type: String, required: true, uppercase: true, trim: true },
    company: { type: String, required: true, trim: true },
    assetType: { type: String, enum: ['stock', 'crypto'], default: 'stock' },
    condition: { type: String, enum: ['above', 'below'], required: true },
    threshold: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['active', 'triggered', 'cancelled'], default: 'active' },
    triggeredPrice: { type: Number },
    triggeredAt: { type: Date },
    notifiedAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

// Listing a user's alerts.
AlertSchema.index({ userId: 1, status: 1 });
// The cron's query: every active alert, grouped by symbol. Indexed in this
// order because the sweep filters on status first and only then cares which
// symbols it has to price.
AlertSchema.index({ status: 1, symbol: 1 });

export const PriceAlertModel: Model<PriceAlert> =
  (models?.PriceAlert as Model<PriceAlert>) || model<PriceAlert>('PriceAlert', AlertSchema);
