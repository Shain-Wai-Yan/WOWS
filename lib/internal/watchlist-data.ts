import { connectToDatabase } from '../../database/mongoose.ts';
import { Watchlist } from '../../database/models/watchlist.model.ts';

/** Internal worker-only lookup; email is not a public user lookup key. */
export async function getWatchlistSymbolsByEmail(email: string): Promise<string[]> {
  if (!email || typeof email !== 'string') return [];

  try {
    const mongoose = await connectToDatabase();
    const db = mongoose.connection.db;
    if (!db) throw new Error('MongoDB connection not found');

    const user = await db.collection('user').findOne<{ _id?: unknown; id?: string }>(
      { email },
      { projection: { id: 1 } },
    );
    const userId = user?.id ?? (user?._id ? String(user._id) : null);
    if (!userId) return [];

    const items = await Watchlist.find({ userId }, { symbol: 1 }).lean();
    return items.map((item) => String(item.symbol).toUpperCase());
  } catch (error) {
    console.error('getWatchlistSymbolsByEmail error:', error);
    return [];
  }
}
