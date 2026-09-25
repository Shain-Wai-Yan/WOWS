/**
 * Authoritative Server-Side Crypto Execution & BBO Pricing Adapter.
 *
 * Responsibilities:
 * 1. Fetch fresh, real-time BBO (Best Bid & Offer) quotes directly from exchange REST endpoints.
 * 2. Enforce strict venue integrity:
 *    - Explicit venue: Fails if the selected venue is unavailable.
 *      Never silently switches venues on the user.
 *    - 'auto': Permitted to fallback to an alternate supported venue, recording `fallbackReason`.
 * 3. Split cache policy:
 *    - Market order execution requires `fresh: true` (zero cache reliance).
 *    - Valuation sweeps allow `VALUATION_QUOTE_TTL_MS = 750` in-memory coalescing.
 * 4. Rigorous BBO validation:
 *    - Requires positive non-crossed quotes (bid > 0, ask > 0, ask >= bid).
 *    - Rejects malformed quotes immediately.
 * 5. Yahoo Finance is NEVER used for market execution fills (only permitted for valuation fallback).
 */

import { CRYPTO_VENUES, SUPPORTED_CRYPTO_VENUES, type CryptoVenue } from '../market-engine/types.ts';
import type { OrderSide } from './engine.ts';
import { cleanRawSymbol } from '../market-engine/market-resolver.ts';

export const VALUATION_QUOTE_TTL_MS = 750;
const FETCH_TIMEOUT_MS = 3000;

export interface CryptoExecutionQuote {
  bid: number;
  ask: number;
  last: number;
  executionPrice: number;
  requestedVenue: CryptoVenue | 'auto';
  venue: CryptoVenue;
  quoteCurrency: string;
  exchangeTimestamp?: number;
  receivedAt: number;
  source: 'rest-bbo' | 'book' | 'fallback-bbo';
  fallbackReason?: string;
}

export interface CryptoExecutionOptions {
  symbol: string;
  venue?: CryptoVenue | 'auto';
  side?: OrderSide;
  quantity?: number;
  fresh?: boolean;
}

interface CachedQuote {
  quote: CryptoExecutionQuote;
  timestamp: number;
}

const valuationCache = new Map<string, CachedQuote>();
const MAX_VALUATION_CACHE_ENTRIES = 256;

function cacheValuationQuote(key: string, quote: CryptoExecutionQuote): void {
  valuationCache.delete(key);
  valuationCache.set(key, { quote, timestamp: Date.now() });
  while (valuationCache.size > MAX_VALUATION_CACHE_ENTRIES) {
    const oldest = valuationCache.keys().next().value;
    if (oldest === undefined) break;
    valuationCache.delete(oldest);
  }
}

/**
 * Normalizes input symbol to exchange product ID format.
 */
export function formatVenuePair(venue: CryptoVenue, symbol: string): { productId: string; base: string; quote: string } {
  let s = (symbol ?? '').trim().toUpperCase();
  const prefixes = Object.keys(CRYPTO_VENUES).map((v) => `${v.toUpperCase()}:`);
  for (const p of prefixes) {
    if (s.startsWith(p)) {
      s = s.slice(p.length);
      break;
    }
  }

  const defaultQuote = CRYPTO_VENUES[venue].defaultQuote;
  let base = '';
  let quote: string = defaultQuote;

  const delimMatch = s.match(/^([A-Z0-9]+)[-/_]([A-Z0-9]+)$/);
  if (delimMatch) {
    base = delimMatch[1];
    quote = delimMatch[2];
    if (quote === 'USD' && defaultQuote !== 'USD') {
      quote = defaultQuote;
    }
  } else {
    const clean = s.replace(/[-/_]/g, '');
    base = clean;
    if (clean === 'USDC') {
      base = 'USDC';
      quote = 'USDT';
    } else if (clean === 'USDT') {
      base = 'USDT';
      quote = 'USDC';
    } else if (clean.length > 4 && clean.endsWith('USDT')) {
      base = clean.slice(0, -4);
      quote = 'USDT';
    } else if (clean.length > 4 && clean.endsWith('USDC')) {
      base = clean.slice(0, -4);
      quote = 'USDC';
    } else if (clean.length > defaultQuote.length && clean.endsWith(defaultQuote)) {
      base = clean.slice(0, -defaultQuote.length);
      quote = defaultQuote;
    } else if (clean.length > 3 && clean.endsWith('USD')) {
      base = clean.slice(0, -3);
      quote = defaultQuote;
    }
  }

  if (!base) base = 'BTC';

  if (venue === 'upbit') {
    return { productId: `${quote}-${base}`, base, quote };
  } else if (venue === 'okx' || venue === 'bitvavo') {
    return { productId: `${base}-${quote}`, base, quote };
  } else if (venue === 'cryptocom') {
    return { productId: `${base}_${quote}`, base, quote };
  } else {
    // binance, bybit, bitget, kraken, htx
    return { productId: `${base}${quote}`, base, quote };
  }
}

type RawExecutionQuote = Omit<CryptoExecutionQuote, 'executionPrice' | 'requestedVenue'>;

function validBbo(
  venue: CryptoVenue,
  quoteCurrency: string,
  bidValue: unknown,
  askValue: unknown,
  lastValue?: unknown,
  exchangeTimestamp?: unknown,
): RawExecutionQuote | null {
  const bid = Number(bidValue);
  const ask = Number(askValue);
  const last = Number(lastValue ?? (bid + ask) / 2);
  if (!Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask <= 0 || ask < bid) return null;
  const timestamp = Number(exchangeTimestamp);
  return {
    bid,
    ask,
    last: Number.isFinite(last) && last > 0 ? last : (bid + ask) / 2,
    venue,
    quoteCurrency,
    exchangeTimestamp: Number.isFinite(timestamp) && timestamp > 0 ? timestamp : undefined,
    receivedAt: Date.now(),
    source: 'rest-bbo',
  };
}

/**
 * Fetch raw BBO from OKX REST API.
 */
async function fetchOkxBbo(symbol: string): Promise<Omit<CryptoExecutionQuote, 'executionPrice' | 'requestedVenue'> | null> {
  const { productId, quote } = formatVenuePair('okx', symbol);
  const url = `https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(productId)}`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!res.ok) return null;
    const json = await res.json();
    const item = json?.data?.[0];
    if (!item) return null;

    const bid = Number(item.bidPx);
    const ask = Number(item.askPx);
    const last = Number(item.last ?? (bid + ask) / 2);
    const ts = Number(item.ts) || Date.now();

    if (!Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask <= 0 || ask < bid) {
      return null;
    }

    return {
      bid,
      ask,
      last: Number.isFinite(last) && last > 0 ? last : (bid + ask) / 2,
      venue: 'okx',
      quoteCurrency: quote,
      exchangeTimestamp: ts,
      receivedAt: Date.now(),
      source: 'rest-bbo',
    };
  } catch {
    return null;
  }
}

/**
 * Fetch raw BBO from Coinbase REST API.
 */

/**
 * Fetch raw BBO from Binance REST API.
 */
async function fetchBinanceBbo(symbol: string): Promise<Omit<CryptoExecutionQuote, 'executionPrice' | 'requestedVenue'> | null> {
  const { productId, quote } = formatVenuePair('binance', symbol);
  const hosts = ['https://data-api.binance.vision', 'https://api.binance.com'];

  for (const host of hosts) {
    try {
      const url = `${host}/api/v3/ticker/bookTicker?symbol=${encodeURIComponent(productId)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      if (!res.ok) continue;
      const item = await res.json();
      if (!item || item.code !== undefined) continue; // e.g. geo-restricted or error code

      const bid = Number(item.bidPrice);
      const ask = Number(item.askPrice);
      const last = (bid + ask) / 2;

      if (!Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask <= 0 || ask < bid) {
        continue;
      }

      return {
        bid,
        ask,
        last,
        venue: 'binance',
        quoteCurrency: quote,
        receivedAt: Date.now(),
        source: 'rest-bbo',
      };
    } catch {
      continue;
    }
  }

  return null;
}

async function fetchBybitBbo(symbol: string): Promise<RawExecutionQuote | null> {
  const { productId, quote } = formatVenuePair('bybit', symbol);
  try {
    const res = await fetch(`https://api.bybit.com/v5/market/tickers?category=spot&symbol=${encodeURIComponent(productId)}`, {
      headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json?.retCode !== 0) return null;
    const item = json?.result?.list?.[0];
    return item ? validBbo('bybit', quote, item.bid1Price, item.ask1Price, item.lastPrice, json.time) : null;
  } catch {
    return null;
  }
}

async function fetchBitgetBbo(symbol: string): Promise<RawExecutionQuote | null> {
  const { productId, quote } = formatVenuePair('bitget', symbol);
  try {
    const res = await fetch(`https://api.bitget.com/api/v2/spot/market/tickers?symbol=${encodeURIComponent(productId)}`, {
      headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json?.code !== '00000') return null;
    const item = json?.data?.[0];
    return item ? validBbo('bitget', quote, item.bidPr, item.askPr, item.lastPr, item.ts) : null;
  } catch {
    return null;
  }
}

/**
 * Fetch raw BBO for a specific venue.
 */
async function fetchBboForVenue(
  venue: CryptoVenue,
  symbol: string,
): Promise<Omit<CryptoExecutionQuote, 'executionPrice' | 'requestedVenue'> | null> {
  switch (venue) {
    case 'okx':
      return await fetchOkxBbo(symbol);
    case 'binance':
      return await fetchBinanceBbo(symbol);
    case 'bybit':
      return await fetchBybitBbo(symbol);
    case 'bitget':
      return await fetchBitgetBbo(symbol);
    default:
      return null;
  }
}

/**
 * Authoritative BBO quote resolver for crypto market execution and valuation.
 */
export async function getCryptoExecutionQuote(
  options: CryptoExecutionOptions,
): Promise<CryptoExecutionQuote | null> {
  const { symbol, venue = 'auto', side, fresh = false } = options;
  const requestedVenue = venue;
  const cacheKey = `${requestedVenue}:${cleanRawSymbol(symbol)}`;

  // 1. Check in-memory valuation cache if fresh fetch is NOT required
  if (!fresh) {
    const cached = valuationCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp <= VALUATION_QUOTE_TTL_MS) {
      const q = cached.quote;
      const executionPrice = side === 'buy' ? q.ask : side === 'sell' ? q.bid : q.last;
      return { ...q, executionPrice };
    }
  }

  let rawQuote: Omit<CryptoExecutionQuote, 'executionPrice' | 'requestedVenue'> | null = null;
  let fallbackReason: string | undefined;

  if (requestedVenue !== 'auto') {
    // Explicit venue selected: MUST execute on this venue or fail
    rawQuote = await fetchBboForVenue(requestedVenue, symbol);
    if (!rawQuote) {
      // Explicit venue unavailable — fail immediately per invariant #1
      return null;
    }
  } else {
    // AUTO is a smart venue route for the paper engine only. Parallel requests
    // keep an unavailable exchange from serializing six independent timeouts.
    const results = await Promise.all(
      SUPPORTED_CRYPTO_VENUES.map((candidate) => fetchBboForVenue(candidate, symbol)),
    );
    const available = results.filter((quote): quote is RawExecutionQuote => quote !== null);
    if (side === 'buy') rawQuote = available.sort((a, b) => a.ask - b.ask)[0] ?? null;
    else if (side === 'sell') rawQuote = available.sort((a, b) => b.bid - a.bid)[0] ?? null;
    else rawQuote = available[0] ?? null;

    if (rawQuote && rawQuote.venue !== SUPPORTED_CRYPTO_VENUES[0]) {
      fallbackReason = `Auto-selected ${rawQuote.venue} from available exchange quotes`;
    }

    if (!rawQuote) {
      return null;
    }
  }

  // Determine execution price based on order side:
  // Market Buy pays the Best Ask; Market Sell receives the Best Bid; Valuation uses Last/Mid.
  const executionPrice = side === 'buy' ? rawQuote.ask : side === 'sell' ? rawQuote.bid : rawQuote.last;

  const quote: CryptoExecutionQuote = {
    ...rawQuote,
    requestedVenue,
    executionPrice,
    fallbackReason,
  };

  // Cache for valuation sweeps
  cacheValuationQuote(cacheKey, quote);

  return quote;
}
