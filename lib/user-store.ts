import { connectToDatabase } from '../database/mongoose.ts';
import type { Filter, Document } from 'mongodb';
import { guardedDb, withWritePermit } from '../database/backup-gate.ts';

/**
 * Direct access to Better Auth's `user` collection.
 *
 * Better Auth's own API can only update the *signed-in* user, and the
 * unsubscribe link in the daily digest has to work from an email client with
 * no session at all. That rules the API out, so both the settings page and the
 * unsubscribe route go through here instead — one place that knows how the
 * user document is keyed.
 */

/**
 * Matches a user by the id Better Auth hands out.
 *
 * The MongoDB adapter surfaces `id` as a string while Mongo stores `_id` as an
 * ObjectId, and which field a given document carries depends on how it was
 * written. Matching on both is cheaper than being wrong.
 */
export async function userIdFilter(userId: string): Promise<Filter<Document>> {
  const { ObjectId } = await import('mongodb');

  if (!ObjectId.isValid(userId)) return { id: userId };

  return { $or: [{ id: userId }, { _id: new ObjectId(userId) }] };
}

/** Match a Better Auth reference field across legacy string and ObjectId rows. */
export async function userReferenceFilter(userId: string, field = 'userId'): Promise<Filter<Document>> {
  const { ObjectId } = await import('mongodb');
  return ObjectId.isValid(userId)
    ? { [field]: { $in: [userId, new ObjectId(userId)] } }
    : { [field]: userId };
}

/** Sets the daily-digest opt-out flag. Returns false when no user matched. */
export async function setDailyDigestOptOut(userId: string, optOut: boolean): Promise<boolean> {
  const mongoose = await connectToDatabase();
  const rawDb = mongoose.connection.db;
  if (!rawDb) throw new Error('MongoDB connection not found');
  const db = guardedDb(rawDb);

  const result = await withWritePermit('user.daily-digest-preference', async () => db
    .collection('user')
    .updateOne(await userIdFilter(userId), {
      $set: { dailyDigestOptOut: optOut, updatedAt: new Date() },
    }));

  return result.matchedCount > 0;
}
