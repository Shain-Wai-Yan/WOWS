import { Schema, model, models, type Document, type Model } from 'mongoose';
import { MAX_STORED_THOUGHT, TITLE_MAX_LENGTH } from '@/lib/conversations/format';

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

// The sidebar's only query: this user's conversations, most recently touched
// first. Compound and in this order because it filters on userId and sorts on
// updatedAt, which is exactly what this index serves without a in-memory sort.
ConversationSchema.index({ userId: 1, updatedAt: -1 });

export const ConversationModel: Model<Conversation> =
  (models?.Conversation as Model<Conversation>) || model<Conversation>('Conversation', ConversationSchema);
