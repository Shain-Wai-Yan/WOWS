import type { ClientSession } from 'mongoose';
import { UserQuotaModel } from '../database/models/userQuota.model.ts';
import { connectToDatabase } from '../database/mongoose.ts';
import { withWritePermit } from '../database/backup-gate.ts';

export type QuotaField = 'watchlistItems' | 'activeAlerts';
type CountSource = {
  countDocuments(filter: Record<string, unknown>): { session(session: ClientSession): PromiseLike<number> };
};

/**
 * Serialize list mutations and commit their counts together. Count real rows
 * under the lock so leaked reservations from older code are repaired on use.
 * Callbacks only perform session-bound DB work: MongoDB may retry them.
 */
export async function withQuotaMutation<T>(
  userId: string,
  field: QuotaField,
  source: CountSource,
  sourceFilter: Record<string, unknown>,
  mutate: (session: ClientSession, count: number) => Promise<T>,
): Promise<T> {
  return withWritePermit('quota.mutation', async () => {
    const connection = await connectToDatabase();
    // Await the unique userId index before concurrent first-use upserts.
    await UserQuotaModel.init();
    // No reservation here. A concurrent first request may win this insert.
    try {
      await UserQuotaModel.updateOne({ userId }, { $setOnInsert: { userId } }, { upsert: true });
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
    }
    const session = await connection.startSession();
    try {
      return await session.withTransaction(async () => {
        const lock = await UserQuotaModel.updateOne({ userId }, { $inc: { revision: 1 } }, { session });
        if (lock.matchedCount !== 1) throw new Error('Quota owner no longer exists');
        const count = await source.countDocuments(sourceFilter).session(session);
        const result = await mutate(session, count);
        const actual = await source.countDocuments(sourceFilter).session(session);
        const initialized = field === 'watchlistItems' ? 'watchlistInitialized' : 'alertsInitialized';
        await UserQuotaModel.updateOne({ userId }, { $set: { [field]: actual, [initialized]: true } }, { session });
        return result;
      });
    } finally {
      await session.endSession();
    }
  });
}
