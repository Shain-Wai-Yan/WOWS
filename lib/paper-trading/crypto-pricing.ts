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
import { getExchangeRateQuote } from './fx.ts';

export const VALUATION_QUOTE_TTL_MS = 750;
const FETCH_TIMEOUT_MS = 3000;

export interface CryptoExecutionQuote {
  bid: number;
  ask: number;
  bidSize?: number;
  askSize?: number;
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
  quote: RawExecutionQuote;
  requestedVenue: CryptoVenue | 'auto';
  fallbackReason?: string;
  timestamp: number;
}

const valuationCache = new Map<string, CachedQuote>();
const venueQuoteInflight = new Map<string, Promise<RawExecutionQuote | null>>();
const MAX_VALUATION_CACHE_ENTRIES = 256;

function cacheValuationQuote(
  key: string,
  quote: RawExecutionQuote,
  requestedVenue: CryptoVenue | 'auto',
  fallbackReason?: string,
): void {
  valuationCache.delete(key);
  valuationCache.set(key, { quote, requestedVenue, fallbackReason, timestamp: Date.now() });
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

type BookLevel = readonly [price: number, size: number];
type RawExecutionQuote = Omit<CryptoExecutionQuote, 'executionPrice' | 'requestedVenue'> & {
  bidLevels?: BookLevel[];
  askLevels?: BookLevel[];
};

function parseBookLevels(value: unknown): BookLevel[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((level): BookLevel[] => {
    if (!Array.isArray(level)) return [];
    const price = Number(level[0]);
    const size = Number(level[1]);
    return Number.isFinite(price) && price > 0 && Number.isFinite(size) && size > 0
      ? [[price, size] as const]
      : [];
  });
}

function validBbo(
  venue: CryptoVenue,
  quoteCurrency: string,
  bidValue: unknown,
  askValue: unknown,
  lastValue?: unknown,
  exchangeTimestamp?: unknown,
  bidSizeValue?: unknown,
  askSizeValue?: unknown,
): RawExecutionQuote | null {
  const bid = Number(bidValue);
  const ask = Number(askValue);
  const last = Number(lastValue ?? (bid + ask) / 2);
  if (!Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask <= 0 || ask < bid) return null;
  const timestamp = Number(exchangeTimestamp);
  const bidSize = Number(bidSizeValue);
  const askSize = Number(askSizeValue);
  return {
    bid,
    ask,
    last: Number.isFinite(last) && last > 0 ? last : (bid + ask) / 2,
    venue,
    quoteCurrency,
    exchangeTimestamp: Number.isFinite(timestamp) && timestamp > 0 ? timestamp : undefined,
    bidSize: Number.isFinite(bidSize) && bidSize > 0 ? bidSize : undefined,
    askSize: Number.isFinite(askSize) && askSize > 0 ? askSize : undefined,
    receivedAt: Date.now(),
    source: 'rest-bbo',
  };
}

function validBook(
  venue: CryptoVenue,
  quoteCurrency: string,
  bidsValue: unknown,
  asksValue: unknown,
  exchangeTimestamp?: unknown,
): RawExecutionQuote | null {
  const bidLevels = parseBookLevels(bidsValue).sort((a, b) => b[0] - a[0]);
  const askLevels = parseBookLevels(asksValue).sort((a, b) => a[0] - b[0]);
  const bid = bidLevels[0];
  const ask = askLevels[0];
  if (!bid || !ask) return null;
  const bbo = validBbo(
    venue, quoteCurrency, bid[0], ask[0], (bid[0] + ask[0]) / 2,
    exchangeTimestamp, bid[1], ask[1],
  );
  return bbo ? { ...bbo, bidLevels, askLevels } : null;
}

/**
 * Fetch raw BBO from OKX REST API.
 */
async function fetchOkxBbo(symbol: string): Promise<RawExecutionQuote | null> {
  const { productId, quote } = formatVenuePair('okx', symbol);
  const url = `https://www.okx.com/api/v5/market/books?instId=${encodeURIComponent(productId)}&sz=100`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!res.ok) return null;
    const json = await res.json();
    const item = json?.data?.[0];
    if (!item) return null;

    return validBook('okx', quote, item.bids, item.asks, item.ts);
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
async function fetchBinanceBbo(symbol: string): Promise<RawExecutionQuote | null> {
  const { productId, quote } = formatVenuePair('binance', symbol);
  const hosts = ['https://data-api.binance.vision', 'https://api.binance.com'];

  for (const host of hosts) {
    try {
      const url = `${host}/api/v3/depth?symbol=${encodeURIComponent(productId)}&limit=100`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });

      if (!res.ok) continue;
      const item = await res.json();
      if (!item || item.code !== undefined) continue; // e.g. geo-restricted or error code
      const book = validBook('binance', quote, item.bids, item.asks);
      if (book) return book;
    } catch {
      continue;
    }
  }

  return null;
}

async function fetchBybitBbo(symbol: string): Promise<RawExecutionQuote | null> {
  const { productId, quote } = formatVenuePair('bybit', symbol);
  try {
    const res = await fetch(`https://api.bybit.com/v5/market/orderbook?category=spot&symbol=${encodeURIComponent(productId)}&limit=50`, {
      headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json?.retCode !== 0) return null;
    const item = json?.result;
    return item ? validBook('bybit', quote, item.b, item.a, item.ts ?? json.time) : null;
  } catch {
    return null;
  }
}

async function fetchBitgetBbo(symbol: string): Promise<RawExecutionQuote | null> {
  const { productId, quote } = formatVenuePair('bitget', symbol);
  try {
    const res = await fetch(`https://api.bitget.com/api/v2/spot/market/orderbook?symbol=${encodeURIComponent(productId)}&type=step0&limit=100`, {
      headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json?.code !== '00000') return null;
    const item = json?.data;
    return item ? validBook('bitget', quote, item.bids, item.asks, item.ts) : null;
  } catch {
    return null;
  }
}

async function fetchKrakenBbo(symbol: string): Promise<RawExecutionQuote | null> {
  const { productId, quote } = formatVenuePair('kraken', symbol);
  try {
    const res = await fetch(`https://api.kraken.com/0/public/Depth?pair=${encodeURIComponent(productId)}&count=100`, {
      headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json || (Array.isArray(json.error) && json.error.length > 0) || typeof json.result !== 'object') return null;
    const item = Object.values(json.result as Record<string, unknown>)[0];
    if (!item || typeof item !== 'object') return null;
    const book = item as { asks?: unknown[][]; bids?: unknown[][] };
    const timestampSeconds = Math.max(Number(book.bids?.[0]?.[2]) || 0, Number(book.asks?.[0]?.[2]) || 0);
    return validBook(
      'kraken', quote, book.bids, book.asks,
      timestampSeconds > 0 ? timestampSeconds * 1000 : undefined,
    );
  } catch {
    return null;
  }
}

async function fetchHtxBbo(symbol: string): Promise<RawExecutionQuote | null> {
  const { productId, quote } = formatVenuePair('htx', symbol);
  try {
    const res = await fetch(`https://api.huobi.pro/market/depth?symbol=${encodeURIComponent(productId.toLowerCase())}&type=step0&depth=20`, {
      headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const item = json?.status === 'ok' ? json.tick : null;
    return item ? validBook('htx', quote, item.bids, item.asks, item.ts ?? json.ts) : null;
  } catch {
    return null;
  }
}

async function fetchCryptoComBbo(symbol: string): Promise<RawExecutionQuote | null> {
  const { productId, quote } = formatVenuePair('cryptocom', symbol);
  try {
    const res = await fetch(
      `https://api.crypto.com/exchange/v1/public/get-book?instrument_name=${encodeURIComponent(productId)}&depth=50`,
      {
        headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    const json = await res.json();
    const item = json?.code === 0 ? json?.result?.data?.[0] : null;
    return item ? validBook('cryptocom', quote, item.bids, item.asks, item.t) : null;
  } catch {
    return null;
  }
}

async function fetchBitvavoBbo(symbol: string): Promise<RawExecutionQuote | null> {
  const { productId, quote } = formatVenuePair('bitvavo', symbol);
  try {
    const res = await fetch(
      `https://api.bitvavo.com/v2/${encodeURIComponent(productId)}/book?depth=100`,
      {
        headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    const item = await res.json();
    return item ? validBook('bitvavo', quote, item.bids, item.asks) : null;
  } catch {
    return null;
  }
}

async function fetchUpbitBbo(symbol: string): Promise<RawExecutionQuote | null> {
  const { productId, quote } = formatVenuePair('upbit', symbol);
  try {
    const res = await fetch(
      `https://sg-api.upbit.com/v1/orderbook?markets=${encodeURIComponent(productId)}&count=1`,
      {
        headers: { 'User-Agent': 'WOWS-PaperEngine/1.0' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    const item = (await res.json())?.[0];
    const levels = Array.isArray(item?.orderbook_units) ? item.orderbook_units : [];
    return levels.length > 0 ? validBook(
      'upbit', quote,
      levels.map((level: { bid_price?: unknown; bid_size?: unknown }) => [level.bid_price, level.bid_size]),
      levels.map((level: { ask_price?: unknown; ask_size?: unknown }) => [level.ask_price, level.ask_size]),
      item.timestamp,
    ) : null;
  } catch {
    return null;
  }
}

/**
 * Fetch raw BBO for a specific venue.
 */
async function fetchBboOnce(
  venue: CryptoVenue,
  symbol: string,
): Promise<RawExecutionQuote | null> {
  switch (venue) {
    case 'okx':
      return await fetchOkxBbo(symbol);
    case 'binance':
      return await fetchBinanceBbo(symbol);
    case 'bybit':
      return await fetchBybitBbo(symbol);
    case 'bitget':
      return await fetchBitgetBbo(symbol);
    case 'kraken':
      return await fetchKrakenBbo(symbol);
    case 'htx':
      return await fetchHtxBbo(symbol);
    case 'cryptocom':
      return await fetchCryptoComBbo(symbol);
    case 'bitvavo':
      return await fetchBitvavoBbo(symbol);
    case 'upbit':
      return await fetchUpbitBbo(symbol);
  }
}

/**
 * Resolve the requested pair, then try the venue's advertised quote currencies.
 * Paper symbols are canonically stored as BASEUSDT, but venues such as Bitvavo
 * and Kraken may list the same base only against EUR or USD.
 */
async function fetchBboForVenueUncoalesced(
  venue: CryptoVenue,
  symbol: string,
): Promise<RawExecutionQuote | null> {
  const requested = formatVenuePair(venue, symbol);
  const quoteCandidates = Array.from(new Set([
    requested.quote,
    ...CRYPTO_VENUES[venue].preferredQuotes.filter((quote) => quote !== 'BTC'),
  ]));

  const requestedResult = await fetchBboOnce(venue, symbol);
  if (requestedResult) return requestedResult;

  // Once the requested pair is known to be unavailable, probe the remaining
  // venue-native quote currencies together. This bounds outage latency without
  // multiplying requests on the normal successful path.
  const fallbackQuotes = quoteCandidates.filter((quote) => quote !== requested.quote);
  const fallbacks = await Promise.all(
    fallbackQuotes.map((quote) => fetchBboOnce(venue, `${requested.base}-${quote}`)),
  );
  return fallbacks.find((quote): quote is RawExecutionQuote => quote !== null) ?? null;
}

async function fetchBboForVenue(
  venue: CryptoVenue,
  symbol: string,
): Promise<RawExecutionQuote | null> {
  const key = `${venue}:${cleanRawSymbol(symbol)}`;
  const active = venueQuoteInflight.get(key);
  if (active) return active;

  const request = fetchBboForVenueUncoalesced(venue, symbol).finally(() => {
    if (venueQuoteInflight.get(key) === request) venueQuoteInflight.delete(key);
  });
  venueQuoteInflight.set(key, request);
  return request;
}

function hasObservedLiquidity(
  quote: RawExecutionQuote,
  side: OrderSide | undefined,
  quantity: number | undefined,
): boolean {
  if (quantity === undefined || side === undefined) return true;
  if (!Number.isFinite(quantity) || quantity <= 0) return false;
  const levels = side === 'buy' ? quote.askLevels : quote.bidLevels;
  if (levels && levels.length > 0) {
    return levels.reduce((total, level) => total + level[1], 0) + Number.EPSILON >= quantity;
  }
  const available = side === 'buy' ? quote.askSize : quote.bidSize;
  return typeof available === 'number' && Number.isFinite(available) && available >= quantity;
}

function executableNativePrice(
  quote: RawExecutionQuote,
  side: OrderSide | undefined,
  quantity: number | undefined,
): number | null {
  if (!side) return quote.last;
  if (quantity === undefined) return side === 'buy' ? quote.ask : quote.bid;
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  const levels = side === 'buy' ? quote.askLevels : quote.bidLevels;
  if (!levels || levels.length === 0) {
    const available = side === 'buy' ? quote.askSize : quote.bidSize;
    return typeof available === 'number' && available >= quantity
      ? side === 'buy' ? quote.ask : quote.bid
      : null;
  }

  let remaining = quantity;
  let notional = 0;
  for (const [price, size] of levels) {
    const filled = Math.min(remaining, size);
    notional += filled * price;
    remaining -= filled;
    if (remaining <= Number.EPSILON) return notional / quantity;
  }
  return null;
}

async function normalizedUsdPrice(
  quote: RawExecutionQuote,
  side: OrderSide | undefined,
  quantity: number | undefined,
): Promise<number | null> {
  try {
    const fx = await getExchangeRateQuote(quote.quoteCurrency, 'USD');
    const nativePrice = executableNativePrice(quote, side, quantity);
    if (nativePrice === null) return null;
    const normalized = nativePrice * fx.rate;
    return Number.isFinite(normalized) && normalized > 0 ? normalized : null;
  } catch {
    return null;
  }
}

function toPublicExecutionQuote(
  rawQuote: RawExecutionQuote,
  requestedVenue: CryptoVenue | 'auto',
  executionPrice: number,
  fallbackReason?: string,
): CryptoExecutionQuote {
  const publicQuote = { ...rawQuote };
  delete publicQuote.bidLevels;
  delete publicQuote.askLevels;
  return {
    ...publicQuote,
    requestedVenue,
    executionPrice,
    fallbackReason,
  };
}

/**
 * Authoritative BBO quote resolver for crypto market execution and valuation.
 */
export async function getCryptoExecutionQuote(
  options: CryptoExecutionOptions,
): Promise<CryptoExecutionQuote | null> {
  const { symbol, venue = 'auto', side, quantity, fresh = false } = options;
  const requestedVenue = venue;
  const cacheKey = `${requestedVenue}:${cleanRawSymbol(symbol)}`;

  // 1. Check in-memory valuation cache if fresh fetch is NOT required
  if (!fresh) {
    const cached = valuationCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp <= VALUATION_QUOTE_TTL_MS) {
      const q = cached.quote;
      if (!hasObservedLiquidity(q, side, quantity)) return null;
      const executionPrice = executableNativePrice(q, side, quantity);
      if (executionPrice === null) return null;
      return toPublicExecutionQuote(
        q,
        cached.requestedVenue,
        executionPrice,
        cached.fallbackReason,
      );
    }
  }

  let rawQuote: RawExecutionQuote | null = null;
  let fallbackReason: string | undefined;

  if (requestedVenue !== 'auto') {
    // Explicit venue selected: MUST execute on this venue or fail
    rawQuote = await fetchBboForVenue(requestedVenue, symbol);
    if (!rawQuote || !hasObservedLiquidity(rawQuote, side, quantity)) {
      // Explicit venue unavailable — fail immediately per invariant #1
      return null;
    }
  } else {
    // AUTO is a smart venue route for the paper engine only. Parallel requests
    // keep an unavailable exchange from serializing six independent timeouts.
    const results = await Promise.all(
      SUPPORTED_CRYPTO_VENUES.map((candidate) => fetchBboForVenue(candidate, symbol)),
    );
    const liquid = results.filter(
      (quote): quote is RawExecutionQuote => quote !== null && hasObservedLiquidity(quote, side, quantity),
    );
    const normalized = await Promise.all(
      liquid.map(async (quote) => ({ quote, usdPrice: await normalizedUsdPrice(quote, side, quantity) })),
    );
    const comparable = normalized.filter(
      (item): item is { quote: RawExecutionQuote; usdPrice: number } => item.usdPrice !== null,
    );
    if (side === 'buy') rawQuote = comparable.sort((a, b) => a.usdPrice - b.usdPrice)[0]?.quote ?? null;
    else if (side === 'sell') rawQuote = comparable.sort((a, b) => b.usdPrice - a.usdPrice)[0]?.quote ?? null;
    else rawQuote = comparable[0]?.quote ?? null;

    if (rawQuote && rawQuote.venue !== SUPPORTED_CRYPTO_VENUES[0]) {
      fallbackReason = `Auto-selected ${rawQuote.venue} from available exchange quotes`;
    }

    if (!rawQuote) {
      return null;
    }
  }

  // Determine execution price based on order side:
  // Market Buy pays the Best Ask; Market Sell receives the Best Bid; Valuation uses Last/Mid.
  const executionPrice = executableNativePrice(rawQuote, side, quantity);
  if (executionPrice === null) return null;

  const quote = toPublicExecutionQuote(rawQuote, requestedVenue, executionPrice, fallbackReason);

  // Keep internal depth for quantity-aware reads while exposing only the
  // stable public quote contract to callers.
  cacheValuationQuote(cacheKey, rawQuote, requestedVenue, fallbackReason);

  return quote;
}
