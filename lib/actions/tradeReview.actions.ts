'use server';

import { connectToDatabase } from '../../database/mongoose.ts';
import { TradeReviewModel } from '../../database/models/tradeReview.model.ts';
import { getSessionUserId } from '../better-auth/session.ts';
import { withWritePermit } from '../../database/backup-gate.ts';

export interface StoredTradeReview {
  episodeVersion: string;
  promptVersion: string;
  model: string;
  content: string;
  createdAt: string;
}

export async function getTradeReview(episodeVersion: string, promptVersion: string, model: string): Promise<StoredTradeReview | null> {
  const userId = await getSessionUserId();
  if (!userId || !validKey(episodeVersion, 500) || !validKey(promptVersion, 100) || !validKey(model, 100)) return null;
  await connectToDatabase();
  const row = await TradeReviewModel.findOne({ userId, episodeVersion, promptVersion, model }).lean();
  return row ? { episodeVersion: row.episodeVersion, promptVersion: row.promptVersion, model: row.model, content: row.content, createdAt: new Date(row.updatedAt).toISOString() } : null;
}

export async function saveTradeReview(review: StoredTradeReview): Promise<{ success: boolean }> {
  const userId = await getSessionUserId();
  if (!userId || !review || typeof review !== 'object' || !validKey(review.episodeVersion, 500)
    || !validKey(review.promptVersion, 100) || !validKey(review.model, 100)
    || typeof review.content !== 'string' || !review.content.trim() || review.content.length > 30_000) return { success: false };
  try {
    await connectToDatabase();
    await withWritePermit('trade-review.save', () => TradeReviewModel.updateOne(
    { userId, episodeVersion: review.episodeVersion, promptVersion: review.promptVersion, model: review.model },
    {
      $set: { content: review.content, updatedAt: new Date() },
      $setOnInsert: { userId, episodeVersion: review.episodeVersion, promptVersion: review.promptVersion, model: review.model, schemaVersion: 1, createdAt: new Date() },
    },
    { upsert: true },
    ));
    return { success: true };
  } catch { return { success: false }; }
}

const validKey = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;
