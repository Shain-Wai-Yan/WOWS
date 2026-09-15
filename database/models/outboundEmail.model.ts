import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';

const { Schema, model, models } = mongoose;

export const EMAIL_STREAMS = ['verification', 'password-reset', 'welcome', 'alert', 'digest'] as const;
export const OUTBOUND_EMAIL_STATUSES = [
  'queued', 'sending', 'sent', 'delivered', 'bounced', 'complained', 'failed', 'suppressed',
] as const;

export type EmailStream = (typeof EMAIL_STREAMS)[number];
export type OutboundEmailStatus = (typeof OUTBOUND_EMAIL_STATUSES)[number];

export interface OutboundEmail extends Document {
  idempotencyKey: string;
  stream: EmailStream;
  recipient: string;
  userId?: string;
  subject: string;
  html: string;
  text: string;
  fromLocalPart: string;
  replyTo: string;
  priority: number;
  selectedAccount?: string;
  from?: string;
  providerMessageId?: string;
  status: OutboundEmailStatus;
  attemptCount: number;
  nextAttemptAt?: Date;
  leaseExpiresAt?: Date;
  lastFailureReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const OutboundEmailSchema = new Schema<OutboundEmail>(
  {
    idempotencyKey: { type: String, required: true, unique: true, immutable: true },
    stream: { type: String, enum: EMAIL_STREAMS, required: true, index: true },
    recipient: { type: String, required: true, lowercase: true, trim: true, index: true },
    userId: { type: String, index: true },
    subject: { type: String, required: true },
    html: { type: String, required: true },
    text: { type: String, required: true },
    fromLocalPart: { type: String, required: true },
    replyTo: { type: String, required: true },
    priority: { type: Number, required: true, default: 10, index: true },
    selectedAccount: { type: String },
    from: { type: String },
    providerMessageId: { type: String, index: true },
    status: { type: String, enum: OUTBOUND_EMAIL_STATUSES, required: true, default: 'queued', index: true },
    attemptCount: { type: Number, required: true, default: 0 },
    nextAttemptAt: { type: Date, index: true },
    leaseExpiresAt: { type: Date, index: true },
    lastFailureReason: { type: String },
  },
  { timestamps: true },
);
OutboundEmailSchema.plugin(backupWriteGuardPlugin);

// The queue worker filters exactly on these fields. A partial index prevents
// sent history from making scheduled retry scans progressively slower.
OutboundEmailSchema.index(
  { status: 1, nextAttemptAt: 1, leaseExpiresAt: 1 },
  { partialFilterExpression: { status: 'queued' } },
);

export const OutboundEmailModel: Model<OutboundEmail> =
  (models?.OutboundEmail as Model<OutboundEmail>) || model<OutboundEmail>('OutboundEmail', OutboundEmailSchema);

export interface EmailSuppression extends Document {
  recipient: string;
  reason: 'bounce' | 'complaint' | 'provider-suppression';
  createdAt: Date;
  updatedAt: Date;
}

const EmailSuppressionSchema = new Schema<EmailSuppression>(
  {
    recipient: { type: String, required: true, unique: true, lowercase: true, trim: true },
    reason: { type: String, enum: ['bounce', 'complaint', 'provider-suppression'], required: true },
  },
  { timestamps: true },
);
EmailSuppressionSchema.plugin(backupWriteGuardPlugin);

export const EmailSuppressionModel: Model<EmailSuppression> =
  (models?.EmailSuppression as Model<EmailSuppression>) || model<EmailSuppression>('EmailSuppression', EmailSuppressionSchema);

export interface ResendWebhookEvent extends Document {
  providerEventId: string;
  accountId: string;
  eventType: string;
  processedAt?: Date;
  revision: number;
  createdAt: Date;
}

const ResendWebhookEventSchema = new Schema<ResendWebhookEvent>(
  {
    providerEventId: { type: String, required: true, unique: true },
    accountId: { type: String, required: true },
    eventType: { type: String, required: true },
    processedAt: { type: Date },
    revision: { type: Number, required: true, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
ResendWebhookEventSchema.plugin(backupWriteGuardPlugin);

export const ResendWebhookEventModel: Model<ResendWebhookEvent> =
  (models?.ResendWebhookEvent as Model<ResendWebhookEvent>) || model<ResendWebhookEvent>('ResendWebhookEvent', ResendWebhookEventSchema);
