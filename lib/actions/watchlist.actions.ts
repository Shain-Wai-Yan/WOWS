'use server';

import { connectToDatabase } from '@/database/mongoose';
import { Watchlist } from '@/database/models/watchlist.model';
import { getAuth } from '@/lib/better-auth/auth';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import type { StockWithData } from '@/types/watchlist.types';
import { getStockQuote } from '@/lib/actions/finnhub.actions';

/**
 * Returns the watchlist symbols for the currently authenticated user.
 * Used to seed the client-side WatchlistProvider. Returns [] when logged out.
 */
export async function getWatchlistSymbols(): Promise<string[]> {
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session?.user) return [];

    await connectToDatabase();

    const items = await Watchlist.find({ userId: session.user.id }, { symbol: 1 }).lean();
    return items.map((i) => String(i.symbol).toUpperCase());
  } catch (err) {
    console.error('getWatchlistSymbols error:', err);
    return [];
  }
}

export async function getWatchlistSymbolsByEmail(email: string): Promise<string[]> {
  if (!email) return [];

  try {
    const mongoose = await connectToDatabase();
    const db = mongoose.connection.db;
    if (!db) throw new Error('MongoDB connection not found');

    // Better Auth stores users in the "user" collection
    const user = await db.collection('user').findOne<{ _id?: unknown; id?: string; email?: string }>({ email });

    if (!user) return [];

    const userId = (user.id as string) || String(user._id || '');
    if (!userId) return [];

    const items = await Watchlist.find({ userId }, { symbol: 1 }).lean();
    return items.map((i) => String(i.symbol));
  } catch (err) {
    console.error('getWatchlistSymbolsByEmail error:', err);
    return [];
  }
}

export async function addToWatchlist(symbol: string, company: string) {
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });
    
    if (!session?.user) {
      return { success: false, error: 'Not authenticated' };
    }

    await connectToDatabase();
    
    await Watchlist.create({
      userId: session.user.id,
      symbol: symbol.toUpperCase(),
      company,
      addedAt: new Date(),
    });

    revalidatePath('/');
    revalidatePath(`/stocks/${symbol}`);
    
    return { success: true };
  } catch (err) {
    // Handle duplicate key error (already in watchlist)
    if (err && typeof err === 'object' && 'code' in err && err.code === 11000) {
      return { success: false, error: 'Already in watchlist' };
    }
    console.error('addToWatchlist error:', err);
    return { success: false, error: 'Failed to add to watchlist' };
  }
}

export async function removeFromWatchlist(symbol: string) {
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });
    
    if (!session?.user) {
      return { success: false, error: 'Not authenticated' };
    }

    await connectToDatabase();
    
    await Watchlist.deleteOne({
      userId: session.user.id,
      symbol: symbol.toUpperCase(),
    });

    revalidatePath('/');
    revalidatePath(`/stocks/${symbol}`);
    
    return { success: true };
  } catch (err) {
    console.error('removeFromWatchlist error:', err);
    return { success: false, error: 'Failed to remove from watchlist' };
  }
}

export async function isInWatchlist(symbol: string): Promise<boolean> {
  // ADD THIS GUARD FIRST
  if (!symbol || typeof symbol !== 'string') return false;

  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });
    
    if (!session?.user) return false;

    await connectToDatabase();
    
    const item = await Watchlist.findOne({
      userId: session.user.id,
      symbol: symbol.toUpperCase(), // Now it is safe to call
    });

    return !!item;
  } catch (err) {
    console.error('isInWatchlist error:', err);
    return false;
  }
}

export async function getWatchlistItems(): Promise<StockWithData[]> {
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session?.user) return [];

    await connectToDatabase();

    const items = await Watchlist.find({
      userId: session.user.id,
    }).lean();

    if (items.length === 0) return [];

    const FINNHUB_API_KEY = process.env.FINNHUB_API_KEY ?? '';

    // Enrich each symbol: Yahoo quote (reliable price/change, intl support) plus a
    // single Finnhub profile call for market cap. Both fail gracefully to 'N/A'.
    const enrichedItems = await Promise.all(
      items.map(async (item) => {
        const symbol = String(item.symbol);
        const base: StockWithData = {
          userId: String(item.userId),
          symbol,
          company: String(item.company),
          addedAt: item.addedAt,
          priceFormatted: 'N/A',
          changeFormatted: 'N/A',
          marketCap: 'N/A',
        };

        try {
          const [quote, profile] = await Promise.all([
            getStockQuote(symbol).catch(() => null),
            FINNHUB_API_KEY
              ? fetch(
                  `https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${FINNHUB_API_KEY}`,
                  { next: { revalidate: 3600 } }
                )
                  .then((r) => (r.ok ? r.json() : null))
                  .catch(() => null)
              : Promise.resolve(null),
          ]);

          const currentPrice = quote?.price ?? 0;
          const changePercent = quote?.changePercent ?? 0;
          // Finnhub returns market cap in millions.
          const marketCapMillions = profile?.marketCapitalization ?? 0;

          return {
            ...base,
            currentPrice,
            changePercent,
            priceFormatted: currentPrice > 0 ? `$${currentPrice.toFixed(2)}` : 'N/A',
            changeFormatted:
              changePercent !== 0
                ? `${changePercent > 0 ? '+' : ''}${changePercent.toFixed(2)}%`
                : 'N/A',
            marketCap: marketCapMillions > 0 ? `$${(marketCapMillions / 1000).toFixed(2)}B` : 'N/A',
          } as StockWithData;
        } catch (err) {
          console.error('Error enriching', symbol, err);
          return base;
        }
      })
    );

    return enrichedItems;
  } catch (err) {
    console.error('getWatchlistItems error:', err);
    return [];
  }
}
