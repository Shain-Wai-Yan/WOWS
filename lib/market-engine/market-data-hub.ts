/**
 * MarketDataHub: Unified multi-venue quote & data coordinator.
 *
 * Architecture:
 * 1. Components NEVER subscribe directly to raw exchange CCXT loops.
 * 2. Guaranteed single underlying wire stream per (venue + symbol + channel).
 * 3. BBO Optimization:
 *    - If an L2 Order Book is already active for a venue/symbol (e.g. primary venue),
 *      top-of-book quotes are derived directly:
 *      bestBid = book.bids[0]
 *      bestAsk = book.asks[0]
 *      Zero redundant shallow watchOrderBook calls!
 *    - For secondary venues without an active full L2 book, uses lightweight
 *      subscribeTicker (watchTicker / bookTicker).
 * 4. Transparent VenueAvailability resolution:
 *    live, connecting, waiting_for_data, aging, stale, platform_restricted,
 *    geo_blocked, unsupported_pair, error.
 */

import type {
  CryptoVenue,
  OrderBook,
  Ticker,
  Trade,
  Candle,
  VenueAvailability,
  Unsubscribe,
} from './types.ts';
import { SUPPORTED_CRYPTO_VENUES, isBrowserMarketDataRestricted } from './types.ts';
import { cryptoMarketAdapter } from './ccxt-runtime.ts';
import { VenueQuoteStore, type VenueLadderSnapshot, type VenueQuote } from './venue-quote-store.ts';
import { parseNormalizedSymbol } from './market-resolver.ts';
import { stablecoinFxCache } from './fx-cache.ts';

export type { VenueQuote, VenueLadderSnapshot };

interface ActiveBookHolder {
  subscribers: Set<(book: OrderBook) => void>;
  latestBook: OrderBook | null;
  latestReceivedAt: number;
  unsubWire: Unsubscribe | null;
}

interface ActiveTickerHolder {
  subscribers: Set<(ticker: Ticker) => void>;
  latestTicker: Ticker | null;
  unsubWire: Unsubscribe | null;
}

export class MarketDataHub {
  private activeBooks = new Map<string, ActiveBookHolder>();
  private activeTickers = new Map<string, ActiveTickerHolder>();
  private ladderStores = new Map<string, VenueQuoteStore>();
  private ladderRefCounts = new Map<string, number>();

  private bookKey(venue: CryptoVenue, symbol: string): string {
    return `${venue}:${symbol}`;
  }

  private tickerKey(venue: CryptoVenue, symbol: string): string {
    return `${venue}:${symbol}`;
  }

  /**
   * Subscribe to Level 2 Order Book.
   * Dispatches to all subscribers and updates cached top-of-book for the BBO ladder.
   */
  public subscribeOrderBook(
    venue: CryptoVenue,
    symbol: string,
    cb: (book: OrderBook) => void,
  ): Unsubscribe {
    const key = this.bookKey(venue, symbol);
    let holder = this.activeBooks.get(key);

    if (!holder) {
      holder = {
        subscribers: new Set(),
        latestBook: null,
        latestReceivedAt: 0,
        unsubWire: null,
      };
      this.activeBooks.set(key, holder);

      holder.unsubWire = cryptoMarketAdapter.subscribeOrderBook(venue, symbol, (book) => {
        holder!.latestBook = book;
        holder!.latestReceivedAt = Date.now();
        for (const sub of holder!.subscribers) {
          if (typeof sub !== 'function') {
            holder!.subscribers.delete(sub);
            continue;
          }
          try {
            sub(book);
          } catch (e) {
            console.error(`[MarketDataHub] Error in order book subscriber (${venue}:${symbol}):`, e);
          }
        }

        // Derive top BBO into any active ladder store for this symbol
        const ladderStore = this.ladderStores.get(symbol);
        if (ladderStore && book.bids.length > 0 && book.asks.length > 0) {
          const topBid = book.bids[0][0];
          const topAsk = book.asks[0][0];
          if (topBid && topAsk) {
            ladderStore.pushQuote(venue, {
              bid: topBid,
              ask: topAsk,
              exchangeTimestamp: book.timestamp,
              quoteCurrency: parseNormalizedSymbol(book.symbol).quote,
            });
          }
        }
      });
    }

    if (typeof cb === 'function') {
      holder.subscribers.add(cb);
    }
    if (holder.latestBook && typeof cb === 'function') {
      try {
        cb(holder.latestBook);
      } catch (error) {
        console.error(`[MarketDataHub] Error in initial order book subscriber (${venue}:${symbol}):`, error);
      }
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const h = this.activeBooks.get(key);
      if (!h) return;
      h.subscribers.delete(cb);
      if (h.subscribers.size === 0) {
        if (h.unsubWire) {
          h.unsubWire();
        }
        this.activeBooks.delete(key);
      }
    };
  }

  /**
   * Subscribe to lightweight Ticker.
   */
  public subscribeTicker(
    venue: CryptoVenue,
    symbol: string,
    cb: (ticker: Ticker) => void,
  ): Unsubscribe {
    const key = this.tickerKey(venue, symbol);
    let holder = this.activeTickers.get(key);

    if (!holder) {
      holder = {
        subscribers: new Set(),
        latestTicker: null,
        unsubWire: null,
      };
      this.activeTickers.set(key, holder);

      holder.unsubWire = cryptoMarketAdapter.subscribeTicker(venue, symbol, (ticker) => {
        holder!.latestTicker = ticker;
        for (const sub of holder!.subscribers) {
          if (typeof sub !== 'function') {
            holder!.subscribers.delete(sub);
            continue;
          }
          try {
            sub(ticker);
          } catch (e) {
            console.error(`[MarketDataHub] Error in ticker subscriber (${venue}:${symbol}):`, e);
          }
        }
      });
    }

    if (typeof cb === 'function') {
      holder.subscribers.add(cb);
    }
    if (holder.latestTicker && typeof cb === 'function') {
      try {
        cb(holder.latestTicker);
      } catch (error) {
        console.error(`[MarketDataHub] Error in initial ticker subscriber (${venue}:${symbol}):`, error);
      }
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const h = this.activeTickers.get(key);
      if (!h) return;
      h.subscribers.delete(cb);
      if (h.subscribers.size === 0) {
        if (h.unsubWire) {
          h.unsubWire();
        }
        this.activeTickers.delete(key);
      }
    };
  }

  /**
   * Subscribes to trades directly through the adapter.
   */
  public subscribeTrades(
    venue: CryptoVenue,
    symbol: string,
    cb: (trade: Trade) => void,
  ): Unsubscribe {
    return cryptoMarketAdapter.subscribeTrades(venue, symbol, cb);
  }

  /**
   * Subscribes to candles directly through the adapter.
   */
  public subscribeCandles(
    venue: CryptoVenue,
    symbol: string,
    timeframe: string,
    cb: (candle: Candle) => void,
  ): Unsubscribe {
    return cryptoMarketAdapter.subscribeCandles(venue, symbol, timeframe, cb);
  }

  /**
   * Returns authoritative VenueAvailability state.
   */
  public getVenueAvailability(venue: CryptoVenue, quoteFreshness?: 'live' | 'aging' | 'stale', symbol?: string): VenueAvailability {
    if (symbol && typeof cryptoMarketAdapter.isPairSupported === 'function') {
      const isSupp = cryptoMarketAdapter.isPairSupported(venue, symbol);
      if (isSupp === false) {
        return 'unsupported_pair';
      }
    }

    const connState = cryptoMarketAdapter.getConnectionState(venue);

    if (connState === 'platform_restricted') return 'platform_restricted';
    if (connState === 'geo_blocked') return 'geo_blocked';
    if (connState === 'error') return 'error';

    if (isBrowserMarketDataRestricted(venue) && typeof window !== 'undefined') {
      return 'platform_restricted';
    }

    if (quoteFreshness === 'live' || quoteFreshness === 'aging') {
      return quoteFreshness;
    }

    if (connState === 'connecting') return 'connecting';
    if (connState === 'waiting_for_data') return 'waiting_for_data';

    if (quoteFreshness) {
      return quoteFreshness;
    }

    return connState === 'connected' ? 'live' : 'connecting';
  }

  /**
   * Subscribes to the Multi-Venue BBO Ladder for a given symbol.
   *
   * Coordinates quote derivation:
   * - If an L2 book is already active on a venue, derives top-of-book from that.
   * - Otherwise subscribes to lightweight ticker stream.
   * - NEVER launches a duplicate shallow watchOrderBook(1)!
   */
  public subscribeVenueLadder(
    symbol: string,
    primaryVenue: CryptoVenue,
    cb: (snapshot: VenueLadderSnapshot) => void,
  ): Unsubscribe {
    let store = this.ladderStores.get(symbol);
    if (!store) {
      store = new VenueQuoteStore(symbol);
      this.ladderStores.set(symbol, store);
    }
    this.ladderRefCounts.set(symbol, (this.ladderRefCounts.get(symbol) ?? 0) + 1);

    const quote = parseNormalizedSymbol(symbol).quote;
    if (quote && quote !== 'USD' && stablecoinFxCache.isStale(quote)) {
      void stablecoinFxCache.refreshRate(quote).then((rate) => {
        if (rate !== null && this.ladderStores.get(symbol) === store) {
          store!.invalidateNormalization();
        }
      });
    }

    const unsubs: Unsubscribe[] = [];
    const pendingStarts = new Set<ReturnType<typeof setTimeout>>();
    let released = false;

    // Start the visible venue first, then fan out. Browser-restricted venues
    // remain explicit in availability without constructing dead runtimes.
    const venueOrder = [
      primaryVenue,
      ...SUPPORTED_CRYPTO_VENUES.filter((venue) => venue !== primaryVenue),
    ];
    const startVenue = (venue: CryptoVenue) => {
      if (released) return;
      if (typeof window !== 'undefined' && isBrowserMarketDataRestricted(venue)) return;
      // Availability can change without a quote frame (geo block, unsupported
      // pair, reconnect). Mark the shared snapshot dirty so the ladder reports
      // that state instead of remaining stuck on "connecting".
      unsubs.push(cryptoMarketAdapter.onConnectionStateChange(venue, () => {
        if (!released) store!.invalidateNormalization();
      }));
      const bookHolder = this.activeBooks.get(this.bookKey(venue, symbol));

      // If active L2 book exists, seed initial quote immediately
      if (bookHolder?.latestBook && bookHolder.latestBook.bids.length > 0 && bookHolder.latestBook.asks.length > 0) {
        store.pushQuote(venue, {
          bid: bookHolder.latestBook.bids[0][0],
          ask: bookHolder.latestBook.asks[0][0],
          exchangeTimestamp: bookHolder.latestBook.timestamp,
          quoteCurrency: parseNormalizedSymbol(bookHolder.latestBook.symbol).quote,
        });
      }

      // Also listen to ticker for fallback/secondary BBO
      const tickerUnsub = this.subscribeTicker(venue, symbol, (ticker) => {
        // Only use ticker if no active book holder exists for this venue to prevent jitter
        const activeBook = this.activeBooks.get(this.bookKey(venue, symbol));
        if (!activeBook || !activeBook.latestBook || Date.now() - activeBook.latestReceivedAt > 3_000) {
          if (ticker.bid && ticker.ask) {
            store!.pushQuote(venue, {
              bid: ticker.bid,
              ask: ticker.ask,
              exchangeTimestamp: ticker.timestamp,
              quoteCurrency: parseNormalizedSymbol(ticker.symbol).quote,
            });
          }
        }
      });
      unsubs.push(tickerUnsub);

      // Upbit ticker channel streams 24h statistics without bid/ask top-of-book;
      // subscribe order book to capture live top-of-book quotes.
      if (venue === 'upbit') {
        const bookUnsub = this.subscribeOrderBook(venue, symbol, (book) => {
          if (book.bids.length > 0 && book.asks.length > 0) {
            store!.pushQuote(venue, {
              bid: book.bids[0][0],
              ask: book.asks[0][0],
              exchangeTimestamp: book.timestamp,
              quoteCurrency: parseNormalizedSymbol(book.symbol).quote,
            });
          }
        });
        unsubs.push(bookUnsub);
      }
    };

    // Opening nine exchange sockets in the same task causes a burst of module
    // initialization, DNS/TLS work, and React updates. Keep the selected venue
    // immediate and progressively fan out the comparison venues.
    for (const [index, venue] of venueOrder.entries()) {
      if (typeof window !== 'undefined' && isBrowserMarketDataRestricted(venue)) continue;
      if (index === 0) {
        startVenue(venue);
        continue;
      }
      const timer = setTimeout(() => {
        pendingStarts.delete(timer);
        startVenue(venue);
      }, index * 150);
      timer.unref?.();
      pendingStarts.add(timer);
    }

    // Subscribe caller to store presentation snapshot
    const storeUnsub = store.subscribe((snap) => {
      // Enhance snapshot with live connection availability
      for (const v of SUPPORTED_CRYPTO_VENUES) {
        const q = snap.quotes[v];
        const avail = this.getVenueAvailability(v, q?.freshness, symbol);
        snap.availability[v] = avail;
      }
      cb(snap);
    });

    return () => {
      if (released) return;
      released = true;
      storeUnsub();
      for (const timer of pendingStarts) clearTimeout(timer);
      pendingStarts.clear();
      for (const u of unsubs) u();
      const remaining = (this.ladderRefCounts.get(symbol) ?? 1) - 1;
      if (remaining <= 0) {
        this.ladderRefCounts.delete(symbol);
        const current = this.ladderStores.get(symbol);
        if (current === store) {
          current.destroy();
          this.ladderStores.delete(symbol);
        }
      } else {
        this.ladderRefCounts.set(symbol, remaining);
      }
    };
  }

  /**
   * Subscribes to the BBO quote for a specific venue and symbol.
   * Coordinates quote derivation through the underlying VenueQuoteStore,
   * providing top-of-book best bid, best ask, spread, and freshness.
   */
  public subscribeQuote(
    venue: CryptoVenue | 'auto',
    symbol: string,
    cb: (quote: VenueQuote) => void,
  ): Unsubscribe {
    if (venue === 'auto') {
      return this.subscribeVenueLadder(symbol, 'okx', (snap) => {
        const quote = snap.bestAskVenue && snap.quotes[snap.bestAskVenue]
          ? snap.quotes[snap.bestAskVenue]
          : SUPPORTED_CRYPTO_VENUES.map((candidate) => snap.quotes[candidate]).find(Boolean) ?? null;
        if (quote) cb(quote);
      });
    }

    const emit = (bid: number, ask: number, exchangeTimestamp: number): void => {
      if (!Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask < bid) return;
      const { base, quote } = parseNormalizedSymbol(symbol);
      const spread = ask - bid;
      cb({
        venue,
        base,
        quote,
        bid,
        ask,
        spread,
        bps: bid > 0 ? (spread / bid) * 10_000 : 0,
        exchangeTimestamp,
        receivedAt: Date.now(),
        ageMs: 0,
        freshness: 'live',
        isStale: false,
        availability: 'live',
      });
    };

    if (venue === 'upbit') {
      return this.subscribeOrderBook(venue, symbol, (book) => {
        if (book.bids.length > 0 && book.asks.length > 0) {
          emit(book.bids[0][0], book.asks[0][0], book.timestamp);
        }
      });
    }

    const unsubs: Unsubscribe[] = [];
    if (this.activeBooks.has(this.bookKey(venue, symbol))) {
      unsubs.push(this.subscribeOrderBook(venue, symbol, (book) => {
        if (book.bids.length > 0 && book.asks.length > 0) {
          emit(book.bids[0][0], book.asks[0][0], book.timestamp);
        }
      }));
    }

    unsubs.push(this.subscribeTicker(venue, symbol, (ticker) => {
      const book = this.activeBooks.get(this.bookKey(venue, symbol));
      if (book?.latestBook && Date.now() - book.latestReceivedAt <= 3_000) return;
      emit(ticker.bid, ticker.ask, ticker.timestamp);
    }));

    let released = false;
    return () => {
      if (released) return;
      released = true;
      for (const unsubscribe of unsubs) unsubscribe();
    };
  }
}

export const marketDataHub = new MarketDataHub();
