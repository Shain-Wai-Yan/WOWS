import mongoose, { type Document, type Model } from 'mongoose';
import { backupWriteGuardPlugin } from '../backup-gate.ts';
const { Schema, model, models } = mongoose;
import { MAX_STORED_THOUGHT, TITLE_MAX_LENGTH } from '../../lib/conversations/format.ts';

/**
 * Both caps are doubled here because Mongoose's `maxlength` counts UTF-16
 * units while `deriveTitle` and `boundMessages` cap **code points** — a title
 * of 60 emoji is legal and 120 units long. An astral code point is exactly two
 * units and everything else is one, so doubling can never reject input the pure
 * functions already allowed. The `+ 1` covers the ellipsis they append.
 */
const TITLE_MAXLENGTH_UTF16 = (TITLE_MAX_LENGTH + 1) * 2;
const THOUGHT_MAXLENGTH_UTF16 = (MAX_STORED_THOUGHT + 1) * 2;

/**
 * A saved AI Analyst conversation.
 *
 * Messages are embedded rather than kept in their own collection: they are only
 * ever read as a whole conversation, never queried across conversations, and
 * embedding makes loading one a single document fetch. `boundMessages` caps the
 * array before it is written, which is what keeps that safe — an unbounded
 * embedded array is how you eventually meet Mongo's 16MB document limit.
 *
 * Only `role`, `content` and `thought` are stored. The client's `id` and
 * `isStreaming` are rendering state and would be stale the moment they landed.
 */
export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  /** The model's reasoning trace, truncated — see `MAX_STORED_THOUGHT`. */
  thought?: string;
}

export interface Conversation extends Document {
  userId: string;
  title: string;
  messages: ConversationMessage[];
  createdAt: Date;
  updatedAt: Date;
}

const ConversationMessageSchema = new Schema<ConversationMessage>(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    thought: { type: String, maxlength: THOUGHT_MAXLENGTH_UTF16 },
  },
  { _id: false },
);

const ConversationSchema = new Schema<Conversation>(
  {
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true, maxlength: TITLE_MAXLENGTH_UTF16, trim: true },
    messages: { type: [ConversationMessageSchema], default: [] },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);
ConversationSchema.plugin(backupWriteGuardPlugin);

// The sidebar's only query: this user's conversations, most recently touched
// first. Compound and in this order because it filters on userId and sorts on
// updatedAt, which is exactly what this index serves without a in-memory sort.
ConversationSchema.index({ userId: 1, updatedAt: -1 });

/**
 * How long an untouched conversation is kept. Measured from `updatedAt`, so
 * anything still being used is continually renewed and never expires — only
 * genuinely abandoned threads age out.
 */
export const CONVERSATION_RETENTION_DAYS = 365;

/**
 * Retention, enforced by Mongo itself rather than by a job.
 *
 * `boundMessages` caps how large one conversation gets, but nothing capped how
 * many conversations accumulate: every thread ever started was kept forever,
 * against a 512MB free-tier cluster. That is fine for months and not fine
 * indefinitely, and the failure mode is a database that fills up silently.
 *
 * A TTL index rather than a scheduled sweep, deliberately. Mongo expires these
 * server-side on its own background timer, which costs no Inngest executions —
 * and Inngest's quota is the scarcest resource this deployment has (two
 * per-minute crons already dominate it). A pruning job would have made the
 * tighter constraint worse to relieve the looser one.
 *
 * Note this deletes user data, quietly, a year after they last touched it. That
 * is a product decision as much as a technical one; raise the constant if a
 * year is too aggressive, and it applies from the next write onward — Mongo
 * builds the index on existing documents too, so long-abandoned threads are
 * collected on the first sweep after deploy.
 */
ConversationSchema.index(
  { updatedAt: 1 },
  { expireAfterSeconds: CONVERSATION_RETENTION_DAYS * 24 * 60 * 60 },
);

export const ConversationModel: Model<Conversation> =
  (models?.Conversation as Model<Conversation>) || model<Conversation>('Conversation', ConversationSchema);
