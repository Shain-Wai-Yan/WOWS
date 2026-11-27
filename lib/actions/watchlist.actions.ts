'use server';

import { connectToDatabase } from '../../database/mongoose.ts';
import { Watchlist } from '../../database/models/watchlist.model.ts';
import { getSessionUserId } from '../../lib/better-auth/session.ts';
import { revalidatePath } from 'next/cache';
import type { ClientSession } from 'mongoose';
import type { StockWithData } from '../../types/watchlist.types.ts';
import { getCryptoMarketCap } from '../../lib/actions/crypto-market.actions.ts';
import { normalizeListName, normalizeWatchNote, parseTargetPrice } from '../../lib/watchlist/format.ts';
import { formatPrice } from '../../lib/watchlist/live-price.ts';
import { parseSymbol } from '../../lib/alerts/engine.ts';
import { invalidateAiContextCache } from '../../lib/redis/ai-context-cache.ts';
import { mapWithConcurrency } from '../../lib/async/concurrency.ts';
import { getCachedMarketCaps } from '../../lib/redis/market-caps.ts';
import { getQuotesForSymbols } from '../../lib/paper-trading/pricing.ts';
import { BACKUP_MAINTENANCE_MESSAGE, isBackupWriteBlockedError, withWritePermit } from '../../database/backup-gate.ts';
import { recordActivity } from '../../lib/observability/store.ts';
import { withQuotaMutation } from '../../lib/quota.ts';

import { isCryptoTicker } from '../../lib/markets/instrument-classification.ts';
import { parseCryptoSymbol, isCryptoAsset, getCryptoBase, areSameCryptoAsset } from '../../lib/instruments/crypto-symbol.ts';
import { CRYPTO_CATEGORY_TAGS } from '../../lib/market-engine/crypto-screener.ts';

const MAX_WATCHLIST_ITEMS = 100;
const CRYPTO_MARKET_CAP_CONCURRENCY = 4;

function isCryptoSymbol(symbol: string): boolean {
  const s = symbol.trim().toUpperCase();
  return (
    isCryptoAsset(s) ||
    s.endsWith('USDT') ||
    s.endsWith('USD') ||
    isCryptoTicker(s) ||
    parseCryptoSymbol(s) !== null ||
    s in CRYPTO_CATEGORY_TAGS
  );
}

/**
 * Returns the watchlist symbols for an already-authenticated user.
 * The caller supplies the user id so server layouts do not resolve the same
 * Better Auth session twice. A null id represents a logged-out visitor.
 */
export async function getMyWatchlistSymbols(): Promise<string[]> {
  try {
    const userId = await getSessionUserId();
    if (!userId) return [];

    await connectToDatabase();

    const items = await Watchlist.find({ userId }, { symbol: 1 }).lean();
    return items.map((i) => String(i.symbol).toUpperCase());
  } catch (err) {
    console.error('getMyWatchlistSymbols error:', err);
    return [];
  }
}

export async function addToWatchlist(symbol: unknown, company: unknown) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return { success: false, error: 'Not authenticated' };
    }

    const parsedSymbol = parseSymbol(symbol);
    if ('error' in parsedSymbol) return { success: false, error: parsedSymbol.error };
    if (typeof company !== 'string' || company.trim().length === 0) {
      return { success: false, error: 'Company name is required' };
    }
    const normalizedCompany = company.trim().slice(0, 120);

    await connectToDatabase();

    const isCrypto = isCryptoSymbol(parsedSymbol.value);
    const containsSymbol = async (session: ClientSession | null = null) => {
      if (!isCrypto) {
        return Boolean(await Watchlist.exists({ userId, symbol: parsedSymbol.value }).session(session));
      }
      const existing = await Watchlist.find({ userId }, { symbol: 1 }).session(session).lean();
      return existing.some((item) => areSameCryptoAsset(String(item.symbol), parsedSymbol.value));
    };

    if (await containsSymbol()) return { success: true };

    const outcome = await withQuotaMutation(userId, 'watchlistItems', Watchlist, { userId }, async (session, count) => {
      // Another tab may have added this symbol or equivalent pair while we waited for the quota lock.
      if (await containsSymbol(session)) return 'existing';
      if (count >= MAX_WATCHLIST_ITEMS) return 'limit';
      await Watchlist.create([{
        userId, symbol: parsedSymbol.value, company: normalizedCompany, addedAt: new Date(),
      }], { session });
      return 'added';
    });
    if (outcome === 'existing') return { success: true };
    if (outcome === 'limit') {
      return { success: false, error: `You can track up to ${MAX_WATCHLIST_ITEMS} symbols.` };
    }

    revalidatePath('/');
    revalidatePath('/workstation');
    revalidatePath('/crypto-dashboard');
    revalidatePath(`/stocks/${parsedSymbol.value}`);
    revalidatePath(`/crypto/${parsedSymbol.value.toLowerCase()}`);
    await invalidateAiContextCache(userId);
    void recordActivity({ actorId: userId, feature: 'watchlist', action: 'item_added' });
    
    return { success: true };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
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
    const userId = await getSessionUserId();
    if (!userId) {
      return { success: false, error: 'Not authenticated' };
    }

    const parsedSymbol = parseSymbol(symbol);
    if ('error' in parsedSymbol) return { success: false, error: parsedSymbol.error };

    await connectToDatabase();
    
    if (!isCryptoSymbol(parsedSymbol.value)) {
      await withQuotaMutation(userId, 'watchlistItems', Watchlist, { userId }, async (session) => {
        await Watchlist.deleteOne({ userId, symbol: parsedSymbol.value }, { session });
      });
    } else {
      const existing = await Watchlist.find({ userId }, { symbol: 1 }).lean();
      const matchingSymbols = existing
        .filter((item) => areSameCryptoAsset(String(item.symbol), parsedSymbol.value))
        .map((item) => String(item.symbol));

      await withQuotaMutation(userId, 'watchlistItems', Watchlist, { userId }, async (session) => {
        if (matchingSymbols.length > 0) {
          await Watchlist.deleteMany({ userId, symbol: { $in: matchingSymbols } }, { session });
        } else {
          await Watchlist.deleteOne({ userId, symbol: parsedSymbol.value }, { session });
        }
      });
    }

    revalidatePath('/');
    revalidatePath('/workstation');
    revalidatePath('/crypto-dashboard');
    revalidatePath(`/stocks/${parsedSymbol.value}`);
    revalidatePath(`/crypto/${parsedSymbol.value.toLowerCase()}`);
    await invalidateAiContextCache(userId);
    void recordActivity({ actorId: userId, feature: 'watchlist', action: 'item_removed' });
    
    return { success: true };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    console.error('removeFromWatchlist error:', err);
    return { success: false, error: 'Failed to remove from watchlist' };
  }
}

export async function isInWatchlist(symbol: string): Promise<boolean> {
  // ADD THIS GUARD FIRST
  if (!symbol || typeof symbol !== 'string') return false;

  try {
    const userId = await getSessionUserId();
    if (!userId) return false;

    await connectToDatabase();
    
    const parsedSymbol = parseSymbol(symbol);
    if ('error' in parsedSymbol) return false;

    // Fast path: for non-crypto assets, use indexed compound lookup directly
    if (!isCryptoSymbol(parsedSymbol.value)) {
      const exists = await Watchlist.exists({ userId, symbol: parsedSymbol.value });
      return Boolean(exists);
    }

    // Crypto path: evaluate canonical asset equivalency (e.g. BTC vs BTC-USDT vs BTCUSD)
    const items = await Watchlist.find({ userId }, { symbol: 1 }).lean();
    return items.some((item) => areSameCryptoAsset(String(item.symbol), parsedSymbol.value));
  } catch (err) {
    console.error('isInWatchlist error:', err);
    return false;
  }
}

export async function getWatchlistItems(): Promise<StockWithData[]> {
  return (await loadWatchlist()).items;
}

export async function getWorkstationWatchlist() {
  return loadWatchlist(true);
}

async function loadWatchlist(includeMembership = false): Promise<{ items: StockWithData[]; membership?: string[] }> {
  try {
    const userId = await getSessionUserId();
    if (!userId) return { items: [] };

    await connectToDatabase();

    const rows = await Watchlist.find({
      userId,
    }).sort({ addedAt: -1 }).limit(MAX_WATCHLIST_ITEMS + Number(includeMembership)).lean();
    const rawItems = rows.slice(0, MAX_WATCHLIST_ITEMS);
    const membership = includeMembership && rows.length <= MAX_WATCHLIST_ITEMS
      ? rawItems.map((item) => String(item.symbol).toUpperCase()) : undefined;

    if (rawItems.length === 0) return { items: [], membership };

    // Deduplicate crypto assets so that equivalent representations (e.g. BTC and BTC-USDT)
    // collapse into a single watchlist row, preferring the dash pair format if present.
    const seenCrypto = new Map<string, number>();
    const items: typeof rawItems = [];
    const redundantIds: unknown[] = [];

    for (const item of rawItems) {
      const sym = String(item.symbol).toUpperCase();
      const base = getCryptoBase(sym);
      if (base) {
        if (seenCrypto.has(base)) {
          const prevIdx = seenCrypto.get(base)!;
          const prevSym = String(items[prevIdx].symbol).toUpperCase();
          if (!prevSym.includes('-') && sym.includes('-')) {
            redundantIds.push(items[prevIdx]._id);
            items[prevIdx] = item;
          } else {
            redundantIds.push(item._id);
          }
          continue;
        }
        seenCrypto.set(base, items.length);
      }
      items.push(item);
    }

    if (redundantIds.length > 0) {
      void Watchlist.deleteMany({ _id: { $in: redundantIds } }).catch(() => {});
    }

    const symbols = items.map((item) => String(item.symbol).toUpperCase());
    const equitySymbols = symbols.filter((symbol) => !isCryptoSymbol(symbol));
    const cryptoSymbols = Array.from(new Set(symbols.filter(isCryptoSymbol)));

    // US equities are fetched through Alpaca's snapshots endpoint in chunks of
    // 100, turning the common 100-row watchlist from 100 Yahoo calls into one
    // provider request. International/crypto symbols and Alpaca misses retain
    // the bounded Yahoo fallback in getQuotesForSymbols.
    const [quotes, cachedMarketCaps, cryptoMarketCapEntries] = await Promise.all([
      getQuotesForSymbols(symbols.map((symbol) => ({
        symbol,
        assetType: isCryptoSymbol(symbol) ? 'crypto' as const : 'stock' as const,
      }))),
      getCachedMarketCaps(equitySymbols),
      mapWithConcurrency(cryptoSymbols, CRYPTO_MARKET_CAP_CONCURRENCY, async (symbol) => {
        const data = await getCryptoMarketCap(symbol).catch(() => null);
        return [symbol, data?.marketCap ?? 0] as const;
      }),
    ]);
    const cryptoMarketCaps = Object.fromEntries(cryptoMarketCapEntries);

    const enrichedItems = items.map((item) => {
      const symbol = String(item.symbol).toUpperCase();
      const quote = quotes[symbol];
      const currentPrice = quote?.price ?? 0;
      const changePercent = quote?.changePercent ?? 0;
      const marketCap = isCryptoSymbol(symbol)
        ? cryptoMarketCaps[symbol] ?? 0
        : cachedMarketCaps[symbol] ?? 0;

      return {
        userId: String(item.userId),
        symbol,
        company: String(item.company),
        addedAt: item.addedAt,
        currentPrice,
        changePercent,
        priceFormatted: formatPrice(currentPrice, quote?.currency),
        quoteCurrency: quote?.currency,
        quoteTimestamp: quote?.timestamp,
        dayLow: quote?.dayLow,
        dayHigh: quote?.dayHigh,
        exchange: quote?.exchange,
        changeFormatted:
          changePercent !== 0
            ? `${changePercent > 0 ? '+' : ''}${changePercent.toFixed(2)}%`
            : 'N/A',
        marketCap: marketCap > 0 ? `$${(marketCap / 1_000_000_000).toFixed(2)}B` : 'N/A',
        targetPrice: typeof item.targetPrice === 'number' ? item.targetPrice : undefined,
        note: item.note || undefined,
        listName: normalizeListName(item.listName),
      } satisfies StockWithData;
    });

    return { items: enrichedItems, membership: redundantIds.length ? undefined : membership };
  } catch (err) {
    console.error('getWatchlistItems error:', err);
    return { items: [] };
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
    const userId = await getSessionUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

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
    const result = await withWritePermit('watchlist.update', () => Watchlist.updateOne({ userId, symbol: normalized }, update));
    if (result.matchedCount === 0) return { success: false, error: 'Not in your watchlist' };

    revalidatePath('/watchlist');
    await invalidateAiContextCache(userId);
    void recordActivity({ actorId: userId, feature: 'watchlist', action: 'item_updated' });
    return { success: true };
  } catch (err) {
    if (isBackupWriteBlockedError(err)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
    console.error('updateWatchlistItem error:', err);
    return { success: false, error: 'Could not save those details' };
  }
}
