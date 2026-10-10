import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';

export type BotTelemetryStatus = 'running' | 'warming_up' | 'halted' | 'cooling_down' | 'attention_required';

export interface BotHeartbeatDoc extends Document {
  botId: string;
  status: BotTelemetryStatus;
  lastSeenAt: Date;
  clientTimestamp: Date;
  activePairs: string[];
  openTradesCount: number;
  currentExposureQuote: number;
  guardState?: {
    realizedToday?: number;
    consecutiveLosses?: number;
    activeCooldowns?: Record<string, number>;
  };
}

const BotHeartbeatSchema = new mongoose.Schema<BotHeartbeatDoc>(
  {
    botId: { type: String, required: true, unique: true, index: true },
    status: {
      type: String,
      enum: ['running', 'warming_up', 'halted', 'cooling_down', 'attention_required'],
      required: true,
    },
    lastSeenAt: { type: Date, required: true, default: Date.now, index: true },
    clientTimestamp: { type: Date, required: true },
    activePairs: [{ type: String }],
    openTradesCount: { type: Number, default: 0 },
    currentExposureQuote: { type: Number, default: 0 },
    guardState: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: false }
);

BotHeartbeatSchema.plugin(backupWriteGuardPlugin);

export const BotHeartbeatModel: Model<BotHeartbeatDoc> =
  (mongoose.models.BotHeartbeat as Model<BotHeartbeatDoc>) ||
  mongoose.model<BotHeartbeatDoc>('BotHeartbeat', BotHeartbeatSchema);

// ── Bounded Event Log ────────────────────────────────────────────────────────
export type BotLogLevel = 'info' | 'warning' | 'error';
export type BotEventType =
  | 'signal_generated'
  | 'guard_blocked'
  | 'risk_exit'
  | 'order_submitted'
  | 'order_filled'
  | 'order_rejected'
  | 'reconciliation_mismatch'
  | 'status_change';

export interface BotEventLogDoc extends Document {
  botId: string;
  eventType: BotEventType;
  level: BotLogLevel;
  message: string;
  details?: Record<string, unknown>;
  createdAt: Date;
}

const BotEventLogSchema = new mongoose.Schema<BotEventLogDoc>(
  {
    botId: { type: String, required: true, index: true },
    eventType: { type: String, required: true, index: true },
    level: { type: String, enum: ['info', 'warning', 'error'], required: true },
    message: { type: String, required: true, maxlength: 500 },
    details: { type: mongoose.Schema.Types.Mixed },
    // Self-prune: Bounded 30-day retention policy prevents log firehose blowup
    createdAt: { type: Date, default: Date.now, index: true, expires: 30 * 24 * 3600 },
  },
  { timestamps: false }
);

BotEventLogSchema.plugin(backupWriteGuardPlugin);
BotEventLogSchema.index({ botId: 1, createdAt: -1 });

export const BotEventLogModel: Model<BotEventLogDoc> =
  (mongoose.models.BotEventLog as Model<BotEventLogDoc>) ||
  mongoose.model<BotEventLogDoc>('BotEventLog', BotEventLogSchema);
