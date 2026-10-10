import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';

export interface BotQuarantinedEvent extends Document {
  botId: string;
  tradeId?: number | string;
  orderId?: string;
  eventType: string;
  reason: string;
  rawPayload: Record<string, unknown>;
  createdAt: Date;
  resolved: boolean;
  resolvedAt?: Date;
  resolutionNote?: string;
}

const BotQuarantinedEventSchema = new mongoose.Schema<BotQuarantinedEvent>(
  {
    botId: { type: String, required: true, index: true },
    tradeId: { type: mongoose.Schema.Types.Mixed },
    orderId: { type: String, index: true },
    eventType: { type: String, required: true },
    reason: { type: String, required: true },
    rawPayload: { type: mongoose.Schema.Types.Mixed, required: true },
    createdAt: { type: Date, default: Date.now, index: true },
    resolved: { type: Boolean, default: false, index: true },
    resolvedAt: { type: Date },
    resolutionNote: { type: String },
  },
  { timestamps: false }
);

BotQuarantinedEventSchema.plugin(backupWriteGuardPlugin);
BotQuarantinedEventSchema.index({ botId: 1, resolved: 1, createdAt: -1 });

export const BotQuarantineModel: Model<BotQuarantinedEvent> =
  (mongoose.models.BotQuarantinedEvent as Model<BotQuarantinedEvent>) ||
  mongoose.model<BotQuarantinedEvent>('BotQuarantinedEvent', BotQuarantinedEventSchema);
