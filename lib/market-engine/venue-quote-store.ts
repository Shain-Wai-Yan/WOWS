/**
 * VenueQuoteStore: Central store for multi-venue BBO (Best Bid / Offer) comparison.
 *
 * Implements:
 * 1. Freshness tracking (LIVE < 1s, AGING 1-3s, STALE > 3s)
 * 2. Independent quote currency tagging (USDT vs USD)
 * 3. USD normalization via StablecoinFxCache for apples-to-apples comparison
 * 4. Stale exclusion from BEST BID, BEST ASK, and TIGHTEST SPREAD
 * 5. 50ms UI batching authority to prevent React render thrashing
 */

import type { CryptoVenue, VenueAvailability, Unsubscribe } from './types.ts';
import {
  CRYPTO_VENUES,
  createCryptoVenueRecord,
  isBrowserMarketDataRestricted,
} from './types.ts';
import { stablecoinFxCache } from './fx-cache.ts';
import { parseNormalizedSymbol } from './market-resolver.ts';

export const QUOTE_AGING_MS = 1000;
export const QUOTE_STALE_MS = 3000;
const TAPE_FLUSH_INTERVAL_MS = 50;

export interface VenueQuote {
  venue: CryptoVenue;
  base: string;
  quote: string;
  bid: number;
  ask: number;
  spread: number;
  bps: number;
  normalizedBid?: number;
  normalizedAsk?: number;
  exchangeTimestamp: number;
  receivedAt: number;
  ageMs: number;
  freshness: 'live' | 'aging' | 'stale';
  isStale: boolean;
  availability: VenueAvailability;
}

export interface VenueLadderSnapshot {
  symbol: string;
  quotes: Record<CryptoVenue, VenueQuote | null>;
  availability: Record<CryptoVenue, VenueAvailability>;
  bestBidVenue: CryptoVenue | null;
  bestAskVenue: CryptoVenue | null;
  tightestSpreadVenue: CryptoVenue | null;
  timestamp: number;
}

export function buildEmptyVenueLadderSnapshot(symbol: string): VenueLadderSnapshot {
  return {
    symbol,
    quotes: createCryptoVenueRecord(() => null),
    availability: createCryptoVenueRecord((venue) =>
      typeof window !== 'undefined' && isBrowserMarketDataRestricted(venue)
        ? 'platform_restricted'
        : 'connecting',
    ),
    bestBidVenue: null,
    bestAskVenue: null,
    tightestSpreadVenue: null,
    timestamp: Date.now(),
  };
}

export class VenueQuoteStore {
  private rawQuotes = new Map<CryptoVenue, {
    base: string;
    quote: string;
    bid: number;
    ask: number;
    exchangeTimestamp: number;
    receivedAt: number;
  }>();

  private symbol: string;
  private subscribers = new Set<(snapshot: VenueLadderSnapshot) => void>();
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private lastSnapshot: VenueLadderSnapshot;
  private dirty = false;
  private lastFreshnessSignature = '';

  constructor(symbol: string) {
    this.symbol = symbol;
    this.lastSnapshot = buildEmptyVenueLadderSnapshot(symbol);
  }

  private buildEmptySnapshot(symbol: string): VenueLadderSnapshot {
    return buildEmptyVenueLadderSnapshot(symbol);
  }

  public setSymbol(symbol: string): void {
    if (this.symbol === symbol) return;
    this.symbol = symbol;
    this.rawQuotes.clear();
    this.lastSnapshot = this.buildEmptySnapshot(symbol);
    this.dirty = true;
    this.notifySubscribers(true);
  }

  /**
   * Pushes a new top-of-book BBO or ticker quote for a venue.
   */
  public pushQuote(
    venue: CryptoVenue,
    data: {
      bid: number;
      ask: number;
      exchangeTimestamp?: number;
      quoteCurrency?: string;
    },
  ): void {
    if (!Number.isFinite(data.bid) || !Number.isFinite(data.ask) || data.bid <= 0 || data.ask <= 0 || data.ask < data.bid) {
      return;
    }

    const { base, quote } = parseNormalizedSymbol(this.symbol);
    const resolvedQuote = (data.quoteCurrency || quote || CRYPTO_VENUES[venue].defaultQuote).toUpperCase();

    this.rawQuotes.set(venue, {
      base: base || 'BTC',
      quote: resolvedQuote,
      bid: data.bid,
      ask: data.ask,
      exchangeTimestamp: data.exchangeTimestamp || Date.now(),
      receivedAt: Date.now(),
    });
    this.dirty = true;

    // A venue may resolve the same base asset against a different native quote
    // (notably Bitvavo's BTC/EUR). Warm that exact FX pair as soon as it is
    // observed so the ladder never compares EUR, KRW, or a stablecoin as if it
    // were USD. Until an observation arrives, the quote remains unranked.
    if (resolvedQuote !== 'USD' && stablecoinFxCache.isStale(resolvedQuote)) {
      void stablecoinFxCache.refreshRate(resolvedQuote).then((rate) => {
        if (rate === null || !this.rawQuotes.has(venue)) return;
        this.invalidateNormalization();
        this.notifySubscribers(true);
      });
    }
  }

  public clearVenue(venue: CryptoVenue): void {
    if (this.rawQuotes.delete(venue)) this.dirty = true;
  }

  public invalidateNormalization(): void {
    this.dirty = true;
  }

  /**
   * Generates a coherent snapshot evaluating freshness, normalization, and best tags.
   */
  public getSnapshot(): VenueLadderSnapshot {
    const now = Date.now();
    const quotes = createCryptoVenueRecord<VenueQuote | null>(() => null);
    const availability = createCryptoVenueRecord<VenueAvailability>((venue) =>
      typeof window !== 'undefined' && isBrowserMarketDataRestricted(venue)
        ? 'platform_restricted'
        : 'connecting',
    );

    let highestBid = -Infinity;
    let bestBidVenue: CryptoVenue | null = null;

    let lowestAsk = Infinity;
    let bestAskVenue: CryptoVenue | null = null;

    let lowestBps = Infinity;
    let tightestSpreadVenue: CryptoVenue | null = null;

    for (const [venue, raw] of this.rawQuotes.entries()) {
      if (!raw) continue;

      const ageMs = Math.max(0, now - raw.receivedAt);
      const freshness: 'live' | 'aging' | 'stale' =
        ageMs > QUOTE_STALE_MS ? 'stale' : ageMs > QUOTE_AGING_MS ? 'aging' : 'live';
      const isStale = freshness === 'stale';

      const spread = Number(Math.max(0, raw.ask - raw.bid).toFixed(8));
      const mid = (raw.bid + raw.ask) / 2;
      const bps = mid > 0 ? (spread / mid) * 10_000 : 0;

      // Normalization via FX cache
      const normBid = stablecoinFxCache.normalizePriceToUsd(raw.bid, raw.quote);
      const normAsk = stablecoinFxCache.normalizePriceToUsd(raw.ask, raw.quote);

      availability[venue] = freshness;

      const venueQuote: VenueQuote = {
        venue,
        base: raw.base,
        quote: raw.quote,
        bid: raw.bid,
        ask: raw.ask,
        spread,
        bps: Number(bps.toFixed(1)),
        normalizedBid: normBid ?? undefined,
        normalizedAsk: normAsk ?? undefined,
        exchangeTimestamp: raw.exchangeTimestamp,
        receivedAt: raw.receivedAt,
        ageMs,
        freshness,
        isStale,
        availability: freshness,
      };

      quotes[venue] = venueQuote;

      // Live and aging quotes remain usable until the documented stale cutoff.
      // Never compare unlike quote currencies without an observed FX rate.
      if (freshness !== 'stale' && normBid !== null && normAsk !== null) {
        if (normBid > highestBid) {
          highestBid = normBid;
          bestBidVenue = venue;
        }
        if (normAsk < lowestAsk) {
          lowestAsk = normAsk;
          bestAskVenue = venue;
        }
        if (bps < lowestBps) {
          lowestBps = bps;
          tightestSpreadVenue = venue;
        }
      }
    }

    return {
      symbol: this.symbol,
      quotes,
      availability,
      bestBidVenue,
      bestAskVenue,
      tightestSpreadVenue,
      timestamp: now,
    };
  }

  public subscribe(cb: (snapshot: VenueLadderSnapshot) => void): Unsubscribe {
    this.subscribers.add(cb);
    try {
      cb(this.getSnapshot());
    } catch (error) {
      console.error('[VenueQuoteStore] Error in initial subscriber:', error);
    }

    if (!this.flushTimer) {
      this.flushTimer = setInterval(() => {
        this.notifySubscribers();
      }, TAPE_FLUSH_INTERVAL_MS);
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
    if (this.subscribers.size === 0) return;
    const snapshot = this.getSnapshot();
    const freshnessSignature = Array.from(this.rawQuotes.keys())
      .map((venue) => `${venue}:${snapshot.quotes[venue]?.freshness ?? 'missing'}`)
      .join('|');
    if (!force && !this.dirty && freshnessSignature === this.lastFreshnessSignature) return;
    this.dirty = false;
    this.lastFreshnessSignature = freshnessSignature;
    this.lastSnapshot = snapshot;
    for (const sub of this.subscribers) {
      try {
        sub(snapshot);
      } catch (error) {
        console.error('[VenueQuoteStore] Error in subscriber:', error);
      }
    }
  }

  public destroy(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    this.subscribers.clear();
    this.rawQuotes.clear();
  }
}
