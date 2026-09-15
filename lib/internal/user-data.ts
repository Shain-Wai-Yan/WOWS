import { connectToDatabase } from '../../database/mongoose.ts';
import { userIdFilter } from '../user-store.ts';

/** Internal worker-only user lookup. Never expose this as a server action. */
export async function getUserContactsByIds(
  userIds: string[],
): Promise<Record<string, { email: string; name: string }>> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  if (unique.length === 0) return {};

  try {
    const mongoose = await connectToDatabase();
    const db = mongoose.connection.db;
    if (!db) throw new Error('Mongoose connection not connected');

    const filters = await Promise.all(unique.map((id) => userIdFilter(id)));
    const users = await db.collection('user')
      .find({ $or: filters }, { projection: { _id: 1, id: 1, email: 1, name: 1 } })
      .toArray();

    const contacts: Record<string, { email: string; name: string }> = {};
    for (const user of users) {
      if (!user.email) continue;
      const contact = { email: String(user.email), name: String(user.name ?? '') };
      if (user.id) contacts[String(user.id)] = contact;
      if (user._id) contacts[String(user._id)] = contact;
    }
    return contacts;
  } catch (error) {
    console.error('Error fetching user contacts:', error);
    return {};
  }
}

/** Internal worker-only digest recipient lookup. */
export async function getAllUsersForNewsEmail() {
  try {
    const mongoose = await connectToDatabase();
    const db = mongoose.connection.db;
    if (!db) throw new Error('Mongoose connection not connected');

    const users = await db.collection('user').find(
      {
        email: { $exists: true, $ne: null },
        emailVerified: true,
        dailyDigestOptOut: { $ne: true },
      },
      { projection: { _id: 1, id: 1, email: 1, name: 1 } },
    ).toArray();

    return users.filter((user) => user.email && user.name).map((user) => ({
      id: user.id || user._id?.toString() || '',
      email: String(user.email),
      name: String(user.name),
    }));
  } catch (error) {
    console.error('Error fetching users for news email:', error);
    return [];
  }
}
