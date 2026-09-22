import { model, models, Schema, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';

export interface TradeReviewDocument {
  userId: string;
  episodeVersion: string;
  promptVersion: string;
  model: string;
  content: string;
  schemaVersion: 1;
  createdAt: Date;
  updatedAt: Date;
}

const TradeReviewSchema = new Schema<TradeReviewDocument>({
  userId: { type: String, required: true, index: true },
  episodeVersion: { type: String, required: true, maxlength: 500 },
  promptVersion: { type: String, required: true, maxlength: 100 },
  model: { type: String, required: true, maxlength: 100 },
  content: { type: String, required: true, maxlength: 30_000 },
  schemaVersion: { type: Number, default: 1 },
}, { timestamps: true });
TradeReviewSchema.plugin(backupWriteGuardPlugin);
TradeReviewSchema.index({ userId: 1, episodeVersion: 1, promptVersion: 1, model: 1 }, { unique: true });
export const TradeReviewModel: Model<TradeReviewDocument> = (models?.TradeReview as Model<TradeReviewDocument>) || model<TradeReviewDocument>('TradeReview', TradeReviewSchema);
