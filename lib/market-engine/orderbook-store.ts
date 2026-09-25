/**
 * OrderBookStore: Presentation batching store for Level 2 Order Books.
 *
 * Encapsulates:
 * 1. Consumption of CCXT Pro's unified watchOrderBook() snapshot (zero manual delta rebuilding).
 * 2. Cumulative depth calculation outward from the spread.
 * 3. Asks visual ordering (descending price, lowest ask touches spread).
 * 4. Bids visual ordering (descending price, highest bid touches spread).
 * 5. Depth Imbalance ratio (resting bids vs asks).
 * 6. 50ms presentation throttle to prevent React render thrashing.
 */

import type { CryptoVenue, OrderBook, Unsubscribe } from './types.ts';
import { cleanRawSymbol, parseNormalizedSymbol } from './market-resolver.ts';

export interface BookLevel {
  price: number;
  size: number;
  cumulative: number;
  depthPercent: number; // 0 to 100%
}

export interface OrderBookSnapshot {
  venue: CryptoVenue;
  symbol: string;
  asks: BookLevel[]; // Visual order: highest price at top, lowest ask at bottom touching spread
  bids: BookLevel[]; // Visual order: highest bid at top touching spread, lowest bid at bottom
  spread: number;
  spreadPercent: number;
  midPrice: number;
  imbalance: {
    bidVolume: number;
    askVolume: number;
    bidRatio: number; // e.g. 61.0%
    askRatio: number; // e.g. 39.0%
  };
  timestamp: number;
}

const ORDERBOOK_FLUSH_INTERVAL_MS = 50;
const DEFAULT_VISIBLE_DEPTH = 5;

export class OrderBookStore {
  private venue: CryptoVenue;
  private symbol: string;
  private depthLimit: number;
  private tickSize: number | null = null;
  private rawBook: OrderBook | null = null;
  private subscribers = new Set<(snapshot: OrderBookSnapshot | null) => void>();
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private dirty = false;

  constructor(
    venue: CryptoVenue,
    symbol: string,
    depthLimit = DEFAULT_VISIBLE_DEPTH,
    tickSize: number | null = null
  ) {
    this.venue = venue;
    this.symbol = symbol;
    this.depthLimit = depthLimit;
    this.tickSize = tickSize;
  }

  public setMarket(venue: CryptoVenue, symbol: string): void {
    const prevBase = parseNormalizedSymbol(this.symbol).base;
    const nextBase = parseNormalizedSymbol(symbol).base;
    if (this.venue === venue && cleanRawSymbol(this.symbol) === cleanRawSymbol(symbol)) return;
    this.venue = venue;
    this.symbol = symbol;
    if (prevBase !== nextBase) {
      this.rawBook = null;
    }
    this.dirty = true;
    this.notifySubscribers(true);
  }

  public setGrouping(tickSize: number | null): void {
    if (this.tickSize === tickSize) return;
    this.tickSize = tickSize;
    this.dirty = true;
    this.notifySubscribers(true);
  }

  /**
   * Pushes a new normalized CCXT watchOrderBook() snapshot into the store.
   * Updates in-memory immediately without artificial delay.
   */
  public pushBook(book: OrderBook): void {
    if (book.venue !== this.venue) return;
    const bookBase = parseNormalizedSymbol(book.symbol).base;
    const storeBase = parseNormalizedSymbol(this.symbol).base;
    if (cleanRawSymbol(book.symbol) !== cleanRawSymbol(this.symbol) && bookBase !== storeBase) return;
    const isFirst = this.rawBook === null;
    this.rawBook = book;
    this.dirty = true;
    if (isFirst) {
      this.notifySubscribers(true);
    }
  }

  /**
   * Processes the raw book into a presentation-ready snapshot:
   * - Buckets prices by tickSize if specified (Auto = raw)
   * - Computes cumulative liquidity outward from the spread
   * - Inverts asks so lowest ask touches the spread
   * - Calculates resting depth imbalance
   */
  public getSnapshot(): OrderBookSnapshot | null {
    if (!this.rawBook || (!this.rawBook.bids.length && !this.rawBook.asks.length)) {
      return null;
    }

    const validBids = this.rawBook.bids.filter(([p, s]) => p > 0 && s > 0);
    const validAsks = this.rawBook.asks.filter(([p, s]) => p > 0 && s > 0);

    if (validBids.length === 0 || validAsks.length === 0) {
      return null;
    }

    let processedBids: [number, number][];
    let processedAsks: [number, number][];

    if (this.tickSize && this.tickSize > 0) {
      const tick = this.tickSize;
      const tickDecimals = (tick.toString().split('.')[1] || '').length;
      const factor = 10 ** tickDecimals;
      const intTick = Math.round(tick * factor);

      // Aggregate bids: bucket = Math.floor(price / tick) * tick
      const bidBuckets = new Map<number, number>();
      for (const [p, s] of validBids) {
        const intPrice = Math.round(p * factor);
        const bucketInt = Math.floor(intPrice / intTick) * intTick;
        const bucket = Number((bucketInt / factor).toFixed(tickDecimals));
        bidBuckets.set(bucket, Number(((bidBuckets.get(bucket) || 0) + s).toFixed(8)));
      }
      processedBids = Array.from(bidBuckets.entries())
        .sort((a, b) => b[0] - a[0])
        .slice(0, this.depthLimit);

      // Aggregate asks: bucket = Math.ceil(price / tick) * tick
      const askBuckets = new Map<number, number>();
      for (const [p, s] of validAsks) {
        const intPrice = Math.round(p * factor);
        const bucketInt = Math.ceil(intPrice / intTick) * intTick;
        const bucket = Number((bucketInt / factor).toFixed(tickDecimals));
        askBuckets.set(bucket, Number(((askBuckets.get(bucket) || 0) + s).toFixed(8)));
      }
      processedAsks = Array.from(askBuckets.entries())
        .sort((a, b) => a[0] - b[0])
        .slice(0, this.depthLimit);
    } else {
      // Sort raw bids descending (highest bid first)
      processedBids = [...validBids].sort((a, b) => b[0] - a[0]).slice(0, this.depthLimit);
      // Sort raw asks ascending (lowest ask first, closest to spread)
      processedAsks = [...validAsks].sort((a, b) => a[0] - b[0]).slice(0, this.depthLimit);
    }

    if (processedBids.length === 0 || processedAsks.length === 0) {
      return null;
    }

    // Ensure exactly this.depthLimit asks are present (fill contiguous ticks outward if needed)
    if (processedAsks.length < this.depthLimit) {
      const tick = this.tickSize && this.tickSize > 0 ? this.tickSize : 1;
      const tickDecimals = (tick.toString().split('.')[1] || '').length;
      let nextPrice = processedAsks[processedAsks.length - 1][0];
      while (processedAsks.length < this.depthLimit) {
        nextPrice = Number((nextPrice + tick).toFixed(tickDecimals));
        processedAsks.push([nextPrice, 0]);
      }
    }

    // Ensure exactly this.depthLimit bids are present (fill contiguous ticks outward if needed)
    if (processedBids.length < this.depthLimit) {
      const tick = this.tickSize && this.tickSize > 0 ? this.tickSize : 1;
      const tickDecimals = (tick.toString().split('.')[1] || '').length;
      let nextPrice = processedBids[processedBids.length - 1][0];
      while (processedBids.length < this.depthLimit) {
        nextPrice = Number((nextPrice - tick).toFixed(tickDecimals));
        if (nextPrice <= 0) break;
        processedBids.push([nextPrice, 0]);
      }
    }

    // 1. Calculate cumulative liquidity for asks from the spread outward
    let askCum = 0;
    const asksSpreadOutward: { price: number; size: number; cumulative: number }[] = [];
    for (const [price, size] of processedAsks) {
      askCum = Number((askCum + size).toFixed(8));
      asksSpreadOutward.push({ price, size, cumulative: askCum });
    }

    // 2. Calculate cumulative liquidity for bids from the spread outward
    let bidCum = 0;
    const bidsSpreadOutward: { price: number; size: number; cumulative: number }[] = [];
    for (const [price, size] of processedBids) {
      bidCum = Number((bidCum + size).toFixed(8));
      bidsSpreadOutward.push({ price, size, cumulative: bidCum });
    }

    // Max cumulative total across both sides to scale depth bar percentages
    const maxCum = Math.max(askCum, bidCum, 0.00001);

    // 3. Reverse asks for visual display (highest ask at top, lowest ask at bottom)
    const displayAsks: BookLevel[] = asksSpreadOutward
      .map((item) => ({
        price: item.price,
        size: item.size,
        cumulative: item.cumulative,
        depthPercent: Math.min(100, Math.round((item.cumulative / maxCum) * 100)),
      }))
      .reverse();

    // 4. Bids stay in spread-outward order (highest bid at top, lowest bid at bottom)
    const displayBids: BookLevel[] = bidsSpreadOutward.map((item) => ({
      price: item.price,
      size: item.size,
      cumulative: item.cumulative,
      depthPercent: Math.min(100, Math.round((item.cumulative / maxCum) * 100)),
    }));

    const lowestAsk = processedAsks[0][0];
    const highestBid = processedBids[0][0];
    const spread = Math.max(0, lowestAsk - highestBid);
    const midPrice = (lowestAsk + highestBid) / 2;
    const spreadPercent = midPrice > 0 ? (spread / midPrice) * 100 : 0;

    // Depth Imbalance calculation
    const totalDepth = bidCum + askCum;
    const bidRatio = totalDepth > 0 ? Number(((bidCum / totalDepth) * 100).toFixed(1)) : 50;
    const askRatio = totalDepth > 0 ? Number((100 - bidRatio).toFixed(1)) : 50;

    return {
      venue: this.venue,
      symbol: this.symbol,
      asks: displayAsks,
      bids: displayBids,
      spread,
      spreadPercent,
      midPrice,
      imbalance: {
        bidVolume: bidCum,
        askVolume: askCum,
        bidRatio,
        askRatio,
      },
      timestamp: this.rawBook.timestamp,
    };
  }

  public subscribe(cb: (snapshot: OrderBookSnapshot | null) => void): Unsubscribe {
    this.subscribers.add(cb);
    try {
      cb(this.getSnapshot());
    } catch (error) {
      console.error('[OrderBookStore] Error in initial subscriber:', error);
    }

    if (!this.flushTimer) {
      this.flushTimer = setInterval(() => {
        this.notifySubscribers();
      }, ORDERBOOK_FLUSH_INTERVAL_MS);
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.subscribers.delete(cb);
      if (this.subscribers.size === 0 && this.flushTimer) {
        clearInterval(this.flushTimer);
        this.flushTimer = null;
      }
    };
  }

  private notifySubscribers(force = false): void {
    if (this.subscribers.size === 0 || (!force && !this.dirty)) return;
    this.dirty = false;
    const snap = this.getSnapshot();
    for (const sub of this.subscribers) {
      try {
        sub(snap);
      } catch (error) {
        console.error('[OrderBookStore] Error in subscriber:', error);
      }
    }
  }

  public destroy(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    this.subscribers.clear();
    this.rawBook = null;
  }
}
