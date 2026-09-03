import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';

const { Schema, model, models } = mongoose;

export const OBSERVABILITY_FEATURES = [
  'authentication',
  'watchlist',
  'paper_trading',
  'alerts',
  'ai_analyst',
  'settings',
] as const;

export type ObservabilityFeature = (typeof OBSERVABILITY_FEATURES)[number];
export type ObservabilityOutcome = 'success' | 'failure' | 'rejected';

export interface ObservabilityEvent extends Document {
  actorHash?: string;
  feature: ObservabilityFeature;
  action: string;
  outcome: ObservabilityOutcome;
  occurredAt: Date;
  expiresAt: Date;
}

const ObservabilityEventSchema = new Schema<ObservabilityEvent>({
  actorHash: { type: String, index: true },
  feature: { type: String, enum: OBSERVABILITY_FEATURES, required: true, index: true },
  action: { type: String, required: true, maxlength: 64 },
  outcome: { type: String, enum: ['success', 'failure', 'rejected'], required: true },
  occurredAt: { type: Date, required: true, default: Date.now, index: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: false });
ObservabilityEventSchema.plugin(backupWriteGuardPlugin);
ObservabilityEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
ObservabilityEventSchema.index({ actorHash: 1, occurredAt: -1 });

export const ObservabilityEventModel: Model<ObservabilityEvent> =
  (models?.ObservabilityEvent as Model<ObservabilityEvent>)
  || model<ObservabilityEvent>('ObservabilityEvent', ObservabilityEventSchema);

export interface ObservabilityCounter extends Document {
  key: string;
  metric: string;
  metricType: 'counter' | 'gauge';
  labels: Record<string, string>;
  value: number;
  updatedAt: Date;
}

const ObservabilityCounterSchema = new Schema<ObservabilityCounter>({
  key: { type: String, required: true, unique: true },
  metric: { type: String, required: true, index: true },
  metricType: { type: String, enum: ['counter', 'gauge'], required: true, default: 'counter', index: true },
  labels: { type: Schema.Types.Mixed, default: {} },
  value: { type: Number, required: true, default: 0 },
  updatedAt: { type: Date, required: true, default: Date.now },
}, { timestamps: false });
ObservabilityCounterSchema.plugin(backupWriteGuardPlugin);

export const ObservabilityCounterModel: Model<ObservabilityCounter> =
  (models?.ObservabilityCounter as Model<ObservabilityCounter>)
  || model<ObservabilityCounter>('ObservabilityCounter', ObservabilityCounterSchema);

export interface ObservabilityDailyRollup extends Document {
  key: string;
  day: string;
  metric: string;
  labels: Record<string, string>;
  value: number;
  expiresAt: Date;
  updatedAt: Date;
}

const ObservabilityDailyRollupSchema = new Schema<ObservabilityDailyRollup>({
  key: { type: String, required: true, unique: true },
  day: { type: String, required: true, index: true },
  metric: { type: String, required: true, index: true },
  labels: { type: Schema.Types.Mixed, default: {} },
  value: { type: Number, required: true, default: 0 },
  expiresAt: { type: Date, required: true },
  updatedAt: { type: Date, required: true, default: Date.now },
}, { timestamps: false });
ObservabilityDailyRollupSchema.plugin(backupWriteGuardPlugin);
ObservabilityDailyRollupSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
ObservabilityDailyRollupSchema.index({ metric: 1, day: -1 });

export const ObservabilityDailyRollupModel: Model<ObservabilityDailyRollup> =
  (models?.ObservabilityDailyRollup as Model<ObservabilityDailyRollup>)
  || model<ObservabilityDailyRollup>('ObservabilityDailyRollup', ObservabilityDailyRollupSchema);
