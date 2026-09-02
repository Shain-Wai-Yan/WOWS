import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';
const { Schema, model, models } = mongoose;

/**
 * Durable work queue — one document per user, forever.
 *
 * Replaces Inngest's cron-driven account sweep with an event-driven work state
 * machine. The document is upserted on first work and then cycled between
 * states; new job documents are never created for the same user.
 *
 * State machine:
 *   ready → claimed → done
 *   ready → claimed → ready   (re-queue after sweep)
 *   claimed: pendingWork = true → done → ready  (new order arrived mid-sweep)
 *
 * The worker is the ONLY thing that transitions out of 'claimed'.
 * External callers (order placement, session watcher) use enqueueAccountWork()
 * which atomically sets pendingWork: true if claimed, never overwriting the status.
 *
 * PaperWork.status is authoritative. PaperAccount.needsWork is a derived
 * convenience/diagnostic field kept in sync but never used for routing decisions.
 */
export type WorkStatus = 'ready' | 'claimed' | 'done';
export type WorkPriority = 'high' | 'normal';

export interface PaperWork extends Document {
  userId:       string;
  status:       WorkStatus;
  priority:     WorkPriority;
  reason:       string;
  nextCheckAt:  Date;
  claimedAt?:   Date;
  claimedBy?:   string;   // WORKER_ID of the claiming process instance
  attempts:     number;   // resets to 0 on successful completion
  pendingWork:  boolean;  // new work arrived while claimed — re-queue after DONE
  updatedAt:    Date;
}

const PaperWorkSchema = new Schema<PaperWork>(
  {
    userId:      { type: String, required: true, unique: true, index: true },
    status:      { type: String, enum: ['ready', 'claimed', 'done'], default: 'ready', required: true },
    priority:    { type: String, enum: ['high', 'normal'], default: 'normal', required: true },
    reason:      { type: String, required: true },
    nextCheckAt: { type: Date, default: Date.now, required: true },
    claimedAt:   { type: Date },
    claimedBy:   { type: String },
    attempts:    { type: Number, default: 0, required: true },
    pendingWork: { type: Boolean, default: false, required: true },
    updatedAt:   { type: Date, default: Date.now, required: true },
  },
  { timestamps: false },
);
PaperWorkSchema.plugin(backupWriteGuardPlugin);

// Primary worker query: find eligible work ordered by priority then time
PaperWorkSchema.index({ status: 1, nextCheckAt: 1, priority: -1 });
// Stuck-job recovery: find claimed jobs that have been held too long
PaperWorkSchema.index({ status: 1, claimedAt: 1 });

export const PaperWorkModel: Model<PaperWork> =
  (models?.PaperWork as Model<PaperWork>) ||
  model<PaperWork>('PaperWork', PaperWorkSchema);
