'use server';

import { connectToDatabase } from '../../database/mongoose.ts';
import { Watchlist } from '../../database/models/watchlist.model.ts';
import { getAuth } from '../../lib/better-auth/auth.ts';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import type { StockWithData } from '../../types/watchlist.types.ts';
import { getStockQuote } from '../../lib/actions/finnhub.actions.ts';
import { getCryptoMarketCap } from '../../lib/actions/coingecko.actions.ts';
import { normalizeListName, normalizeWatchNote, parseTargetPrice } from '../../lib/watchlist/format.ts';
import { parseSymbol } from '../../lib/alerts/engine.ts';
import { invalidateAiContextCache } from '../../lib/redis/ai-context-cache.ts';

const MAX_WATCHLIST_ITEMS = 100;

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

export async function addToWatchlist(symbol: unknown, company: unknown) {
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });
    
    if (!session?.user) {
      return { success: false, error: 'Not authenticated' };
    }

    const parsedSymbol = parseSymbol(symbol);
    if ('error' in parsedSymbol) return { success: false, error: parsedSymbol.error };
    if (typeof company !== 'string' || company.trim().length === 0) {
      return { success: false, error: 'Company name is required' };
    }
    const normalizedCompany = company.trim().slice(0, 120);

    await connectToDatabase();

    const count = await Watchlist.countDocuments({ userId: session.user.id });
    if (count >= MAX_WATCHLIST_ITEMS) {
      return { success: false, error: `You can track up to ${MAX_WATCHLIST_ITEMS} symbols.` };
    }
    
    await Watchlist.create({
      userId: session.user.id,
      symbol: parsedSymbol.value,
      company: normalizedCompany,
      addedAt: new Date(),
    });

    revalidatePath('/');
    revalidatePath(`/stocks/${parsedSymbol.value}`);
    await invalidateAiContextCache(session.user.id);
    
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

    const parsedSymbol = parseSymbol(symbol);
    if ('error' in parsedSymbol) return { success: false, error: parsedSymbol.error };

    await connectToDatabase();
    
    await Watchlist.deleteOne({
      userId: session.user.id,
      symbol: parsedSymbol.value,
    });

    revalidatePath('/');
    revalidatePath(`/stocks/${parsedSymbol.value}`);
    await invalidateAiContextCache(session.user.id);
    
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
    
    const parsedSymbol = parseSymbol(symbol);
    if ('error' in parsedSymbol) return false;

    const item = await Watchlist.findOne({
      userId: session.user.id,
      symbol: parsedSymbol.value,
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
    }).sort({ addedAt: -1 }).limit(MAX_WATCHLIST_ITEMS).lean();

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
          targetPrice: typeof item.targetPrice === 'number' ? item.targetPrice : undefined,
          note: item.note || undefined,
          listName: normalizeListName(item.listName),
        };

        try {
          const isCrypto = symbol.endsWith('USDT') || symbol.endsWith('USD');

          const [quote, profile, cryptoMarketData] = await Promise.all([
            getStockQuote(symbol).catch(() => null),
            FINNHUB_API_KEY && !isCrypto
              ? fetch(
                  `https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${FINNHUB_API_KEY}`,
                  { next: { revalidate: 3600 } }
                )
                  .then((r) => (r.ok ? r.json() : null))
                  .catch(() => null)
              : Promise.resolve(null),
            isCrypto ? getCryptoMarketCap(symbol).catch(() => null) : Promise.resolve(null),
          ]);

          const currentPrice = quote?.price ?? 0;
          const changePercent = quote?.changePercent ?? 0;
          
          let marketCapMillions = 0;
          if (cryptoMarketData && typeof cryptoMarketData.marketCap === 'number') {
            marketCapMillions = cryptoMarketData.marketCap / 1_000_000;
          } else if (profile?.marketCapitalization) {
            marketCapMillions = profile.marketCapitalization;
          } else if (quote?.marketCap) {
            marketCapMillions = quote.marketCap / 1_000_000;
          }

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

/**
 * Save a watchlist item's target price, note and list.
 *
 * One action for all three because the UI edits them in one dialog, and three
 * round trips to save one form is three chances to end up half-applied.
 *
 * Every field is optional and independently clearable: passing `null` for the
 * target removes it, an empty note removes it. A key that is simply absent from
 * `patch` is left alone, so a caller that only wants to move an item between
 * lists does not have to resend the note it never touched.
 */
export async function updateWatchlistItem(
  symbol: string,
  patch: unknown,
): Promise<{ success: boolean; error?: string }> {
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user) return { success: false, error: 'Not authenticated' };

    const parsedSymbol = parseSymbol(symbol);
    if ('error' in parsedSymbol) return { success: false, error: parsedSymbol.error };
    const normalized = parsedSymbol.value;
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      return { success: false, error: 'Watchlist details are required' };
    }
    const fields = patch as {
      targetPrice?: string | number | null;
      note?: string | null;
      listName?: string | null;
    };

    const set: Record<string, unknown> = {};
    const unset: Record<string, ''> = {};

    if ('targetPrice' in fields) {
      const parsed = parseTargetPrice(fields.targetPrice);
      if ('error' in parsed) return { success: false, error: parsed.error };
      // Absence is what "no target" means everywhere that reads it, so clearing
      // unsets the field rather than storing a sentinel zero.
      if (parsed.value == null) unset.targetPrice = '';
      else set.targetPrice = parsed.value;
    }

    if ('note' in fields) {
      const note = normalizeWatchNote(fields.note);
      if (note === undefined) unset.note = '';
      else set.note = note;
    }

    // `listName` has no cleared state — it always resolves to the default.
    if ('listName' in fields) set.listName = normalizeListName(fields.listName);

    if (Object.keys(set).length === 0 && Object.keys(unset).length === 0) {
      return { success: true };
    }

    await connectToDatabase();
    const update: Record<string, unknown> = {};
    if (Object.keys(set).length > 0) update.$set = set;
    if (Object.keys(unset).length > 0) update.$unset = unset;

    // Scoped by userId as well as symbol, so a guessed symbol edits nothing
    // belonging to anyone else.
    const result = await Watchlist.updateOne({ userId: session.user.id, symbol: normalized }, update);
    if (result.matchedCount === 0) return { success: false, error: 'Not in your watchlist' };

    revalidatePath('/watchlist');
    await invalidateAiContextCache(session.user.id);
    return { success: true };
  } catch (err) {
    console.error('updateWatchlistItem error:', err);
    return { success: false, error: 'Could not save those details' };
  }
}
