'use server';

import { connectToDatabase } from '@/database/mongoose';
import { Watchlist } from '@/database/models/watchlist.model';
import { getAuth } from '@/lib/better-auth/auth';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import type { StockWithData } from '@/types/watchlist.types';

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
  } catch (err: any) {
    // Handle duplicate key error (already in watchlist)
    if (err.code === 11000) {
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
    
    if (!session?.user) {
      console.log('[v0] getWatchlistItems: No authenticated user');
      return [];
    }

    console.log('[v0] getWatchlistItems: Fetching for user', session.user.id);

    await connectToDatabase();
    
    const items = await Watchlist.find({
      userId: session.user.id,
    }).lean();

    console.log('[v0] getWatchlistItems: Found', items.length, 'items');

    if (items.length === 0) {
      return [];
    }

    // Fetch current price data for each symbol from Finnhub
    const FINNHUB_API_KEY = process.env.FINNHUB_API_KEY ?? process.env.NEXT_PUBLIC_FINNHUB_API_KEY;
    
    const enrichedItems = await Promise.all(
      items.map(async (item) => {
        try {
          // Fetch quote data
          const quoteRes = await fetch(
            `https://finnhub.io/api/v1/quote?symbol=${item.symbol}&token=${FINNHUB_API_KEY}`,
            { next: { revalidate: 60 } }
          );
          const quote = await quoteRes.json();

          // Fetch profile data for market cap
          const profileRes = await fetch(
            `https://finnhub.io/api/v1/stock/profile2?symbol=${item.symbol}&token=${FINNHUB_API_KEY}`,
            { next: { revalidate: 3600 } }
          );
          const profile = await profileRes.json();

          const currentPrice = quote?.c ?? 0;
          const changePercent = quote?.dp ?? 0;
          const marketCap = profile?.marketCapitalization ?? 0;

          const enriched: StockWithData = {
            userId: String(item.userId),
            symbol: String(item.symbol),
            company: String(item.company),
            addedAt: item.addedAt,
            currentPrice,
            changePercent,
            priceFormatted: currentPrice > 0 ? `$${currentPrice.toFixed(2)}` : 'N/A',
            changeFormatted: changePercent !== 0 ? `${changePercent > 0 ? '+' : ''}${changePercent.toFixed(2)}%` : 'N/A',
            marketCap: marketCap > 0 ? `$${(marketCap / 1000).toFixed(2)}B` : 'N/A',
          };

          console.log('[v0] Enriched', item.symbol, ':', enriched);
          return enriched;
        } catch (err) {
          console.error('[v0] Error enriching', item.symbol, err);
          // Return item with basic data even if API call fails
          return {
            userId: String(item.userId),
            symbol: String(item.symbol),
            company: String(item.company),
            addedAt: item.addedAt,
            priceFormatted: 'N/A',
            changeFormatted: 'N/A',
            marketCap: 'N/A',
          } as StockWithData;
        }
      })
    );

    console.log('[v0] getWatchlistItems: Returning', enrichedItems.length, 'enriched items');
    return enrichedItems;
  } catch (err) {
    console.error('[v0] getWatchlistItems error:', err);
    return [];
  }
}
