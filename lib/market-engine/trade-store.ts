/**
 * TradeStore: Multi-Tier Latency & In-Memory Market Event Hub for WOWS.
 *
 * Implements the single 50ms batching authority requested in the architecture:
 *
 *   CCXT watchTrades()
 *           ↓
 *   CcxtVenueRuntime (normalized Trade)
 *           ↓
 *      TradeStore
 *      ├── Tier 1 (0 ms): Synchronous dispatch to candle aggregators & live chart wicks
 *      ├── Tier 2 (rAF): Coalesced price/ticker callbacks
 *      └── Tier 3 (50 ms): Single batching authority for React Time & Sales UI
 */

import type { CryptoVenue, Trade, CryptoMarketAdapter } from './types.ts';
import { cryptoMarketAdapter } from './ccxt-runtime.ts';

/** Bounded raw trades retained in memory per channel */
const MAX_STORED_TRADES = 2000;

/** Single batching authority interval for UI display (50 ms) */
const TAPE_FLUSH_MS = 50;

export type RawTradeListener = (trade: Trade) => void;
export type TickerPriceListener = (price: number, venue: CryptoVenue, symbol: string) => void;
export type TapeSnapshotListener = (trades: readonly Trade[]) => void;

interface ChannelState {
  venue: CryptoVenue;
  symbol: string;
  channelKey: string;
  trades: Trade[]; // Newest first
  unsubscribeAdapter: (() => void) | null;
  rawListeners: Set<RawTradeListener>;
  priceListeners: Set<TickerPriceListener>;
  snapshotListeners: Set<TapeSnapshotListener>;
  dirty: boolean;
  flushTimer: ReturnType<typeof setInterval> | null;
  rafPending: boolean;
  rafHandle: number | null;
  latestPrice: number | null;
}

export class TradeStore {
  private channels = new Map<string, ChannelState>();
  private readonly adapter?: CryptoMarketAdapter;

  constructor(adapter?: CryptoMarketAdapter) {
    this.adapter = adapter;
  }

  private getChannelKey(venue: CryptoVenue, symbol: string): string {
    return `${venue}:${symbol.toUpperCase()}`;
  }

  private getOrCreateChannel(venue: CryptoVenue, symbol: string): ChannelState {
    const key = this.getChannelKey(venue, symbol);
    let state = this.channels.get(key);

    if (!state) {
      state = {
        venue,
        symbol,
        channelKey: key,
        trades: [],
        unsubscribeAdapter: null,
        rawListeners: new Set(),
        priceListeners: new Set(),
        snapshotListeners: new Set(),
        dirty: false,
        flushTimer: null,
        rafPending: false,
        rafHandle: null,
        latestPrice: null,
      };

      this.channels.set(key, state);
    }

    return state;
  }

  private ensureConnected(state: ChannelState) {
    if (state.unsubscribeAdapter) return;

    // Connect to adapter if available
    const activeAdapter = this.adapter ?? cryptoMarketAdapter;
    if (activeAdapter) {
      state.unsubscribeAdapter = activeAdapter.subscribeTrades(
        state.venue,
        state.symbol,
        (trade: Trade) => this.handleIncomingTrade(state, trade),
      );
    }

    // Start 50ms batching authority timer
    if (!state.flushTimer) {
      state.flushTimer = setInterval(() => {
        if (state.dirty) {
          state.dirty = false;
          // Shallow copy snapshot to guarantee immutability for React
          const snapshot = [...state.trades];
          for (const listener of state.snapshotListeners) {
            try {
              listener(snapshot);
            } catch (error) {
              console.error('[TradeStore] Error in tape listener:', error);
            }
          }
        }
      }, TAPE_FLUSH_MS);
      state.flushTimer?.unref?.();
    }
  }

  private maybeDisconnect(state: ChannelState) {
    const totalListeners =
      state.rawListeners.size +
      state.priceListeners.size +
      state.snapshotListeners.size;

    if (totalListeners === 0) {
      if (state.flushTimer) {
        clearInterval(state.flushTimer);
        state.flushTimer = null;
      }
      if (state.unsubscribeAdapter) {
        state.unsubscribeAdapter();
        state.unsubscribeAdapter = null;
      }
      if (state.rafHandle !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(state.rafHandle);
      }
      state.rafHandle = null;
      state.rafPending = false;
      this.channels.delete(state.channelKey);
    }
  }

  private handleIncomingTrade(state: ChannelState, trade: Trade) {
    // ── Tier 1: Synchronous unbatched dispatch (0 ms delay) ──
    for (const listener of state.rawListeners) {
      try {
        listener(trade);
      } catch (err) {
        console.error('[TradeStore] Error in Tier 1 listener:', err);
      }
    }

    // ── Tier 2: rAF coalesced price dispatch ──
    state.latestPrice = trade.price;
    if (!state.rafPending && typeof requestAnimationFrame !== 'undefined') {
      state.rafPending = true;
      state.rafHandle = requestAnimationFrame(() => {
        state.rafHandle = null;
        state.rafPending = false;
        if (state.latestPrice !== null) {
          for (const listener of state.priceListeners) {
            listener(state.latestPrice, state.venue, state.symbol);
          }
        }
      });
    }

    // ── Tier 3: In-memory ring buffer insertion (newest first) ──
    state.trades.unshift(trade);
    if (state.trades.length > MAX_STORED_TRADES) {
      state.trades.pop();
    }
    state.dirty = true;
  }

  // ── Public Subscriptions ───────────────────────────────────────────────

  /**
   * Subscribe to Tier 1: Immediate, unbatched trade prints (for candle wicks & live indicators)
   */
  public subscribeRawTrades(
    venue: CryptoVenue,
    symbol: string,
    listener: RawTradeListener,
  ): () => void {
    const state = this.getOrCreateChannel(venue, symbol);
    state.rawListeners.add(listener);
    this.ensureConnected(state);

    let released = false;
    return () => {
      if (released) return;
      released = true;
      state.rawListeners.delete(listener);
      this.maybeDisconnect(state);
    };
  }

  /**
   * Subscribe to Tier 2: rAF-coalesced latest price updates
   */
  public subscribePrice(
    venue: CryptoVenue,
    symbol: string,
    listener: TickerPriceListener,
  ): () => void {
    const state = this.getOrCreateChannel(venue, symbol);
    state.priceListeners.add(listener);
    this.ensureConnected(state);

    if (state.latestPrice !== null) {
      try {
        listener(state.latestPrice, state.venue, state.symbol);
      } catch (error) {
        console.error('[TradeStore] Error in initial price listener:', error);
      }
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      state.priceListeners.delete(listener);
      this.maybeDisconnect(state);
    };
  }

  /**
   * Subscribe to Tier 3: 50ms batched immutable snapshots for React Time & Sales UI
   */
  public subscribeTapeSnapshot(
    venue: CryptoVenue,
    symbol: string,
    listener: TapeSnapshotListener,
  ): () => void {
    const state = this.getOrCreateChannel(venue, symbol);
    state.snapshotListeners.add(listener);
    this.ensureConnected(state);

    // Immediately dispatch existing snapshot if available
    if (state.trades.length > 0) {
      try {
        listener([...state.trades]);
      } catch (error) {
        console.error('[TradeStore] Error in initial tape listener:', error);
      }
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      state.snapshotListeners.delete(listener);
      this.maybeDisconnect(state);
    };
  }

  /**
   * Get current cached snapshot synchronously
   */
  public getSnapshot(venue: CryptoVenue, symbol: string): readonly Trade[] {
    const key = this.getChannelKey(venue, symbol);
    return this.channels.get(key)?.trades || [];
  }

  /**
   * Get latest executed price
   */
  public getLatestPrice(venue: CryptoVenue, symbol: string): number | null {
    const key = this.getChannelKey(venue, symbol);
    return this.channels.get(key)?.latestPrice ?? null;
  }
}

/** Application singleton TradeStore */
export const tradeStore = new TradeStore();
