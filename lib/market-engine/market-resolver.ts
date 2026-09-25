/**
 * Dynamic Market & Symbol Resolver.
 *
 * Resolves chart symbols (e.g. "BTCUSD", "ETHUSD", "SOLUSD", "BTC", "BTC/USDT")
 * against the venue's unified market table, extracting true base and quote currencies.
 */

import type { Market } from 'ccxt';
import { CRYPTO_VENUES, type CryptoVenue } from './types.ts';

export interface ResolvedMarket {
  venueSymbol: string;     // Unified symbol for CCXT, e.g. "BTC/USDT" or "BTC/USD"
  base: string;            // e.g. "BTC"
  quote: string;           // e.g. "USDT", "USD"
  notionalCurrency: string;// e.g. "USDT", "USD"
}

// Common quote preferences per venue
const VENUE_PREFERRED_QUOTES: Record<CryptoVenue, readonly string[]> = Object.fromEntries(
  Object.entries(CRYPTO_VENUES).map(([venue, definition]) => [venue, definition.preferredQuotes]),
) as Record<CryptoVenue, readonly string[]>;

/**
 * Normalizes input symbol text by stripping exchange prefixes and separators.
 * e.g. "BINANCE:BTCUSDT" -> "BTCUSDT", "BTC/USD" -> "BTCUSD"
 */
export function cleanRawSymbol(raw: string): string {
  let s = (raw ?? '').trim().toUpperCase();
  const prefixes = Object.keys(CRYPTO_VENUES).map((venue) => `${venue.toUpperCase()}:`);
  for (const p of prefixes) {
    if (s.startsWith(p)) {
      s = s.slice(p.length);
      break;
    }
  }
  if (s.includes(':')) {
    const colonIdx = s.indexOf(':');
    const prefix = s.slice(0, colonIdx);
    const suffix = s.slice(colonIdx + 1);
    // If prefix looks like an exchange name or ticker provider (e.g. "BITVAVO", "UPBIT", "NASDAQ")
    if (prefix.length >= 2 && !prefix.includes('/')) {
      s = suffix;
    } else {
      // Settlement currency suffix like "BTC/USDT:USDT"
      s = prefix;
    }
  }
  return s.replace(/[-/_]/g, '');
}

/**
 * Resolves a symbol dynamically using the exchange's loaded market table if available,
 * with deterministic fallback parsing.
 */
export function resolveMarket(
  markets: Record<string, Market> | undefined | null,
  venue: CryptoVenue,
  chartSymbol: string,
): ResolvedMarket {
  const cleaned = cleanRawSymbol(chartSymbol);

  // If markets table is loaded into the exchange instance
  if (markets && Object.keys(markets).length > 0) {
    // 1. Direct match on unified symbol (e.g. "BTC/USDT" or "BTC/USD")
    if (markets[chartSymbol]) {
      const m = markets[chartSymbol];
      return {
        venueSymbol: m.symbol,
        base: m.base,
        quote: m.quote,
        notionalCurrency: m.quote,
      };
    }

    // 2. Search markets by id or cleaned symbol
    for (const key of Object.keys(markets)) {
      const m = markets[key];
      if (!m || !m.base || !m.quote) continue;

      const unifiedClean = `${m.base}${m.quote}`.toUpperCase();
      if (unifiedClean === cleaned) {
        return {
          venueSymbol: m.symbol,
          base: m.base,
          quote: m.quote,
          notionalCurrency: m.quote,
        };
      }
    }

    // 3. Match base with venue's preferred quote
    const preferredQuotes = VENUE_PREFERRED_QUOTES[venue] ?? ['USDT', 'USD'];
    for (const quote of preferredQuotes) {
      if (cleaned.length > quote.length && cleaned.endsWith(quote)) {
        const base = cleaned.slice(0, -quote.length);
        const candidate = `${base}/${quote}`;
        if (markets[candidate]) {
          const m = markets[candidate];
          return {
            venueSymbol: m.symbol,
            base: m.base,
            quote: m.quote,
            notionalCurrency: m.quote,
          };
        }
      }
    }

    // If cleaned is bare base (e.g. "BTC" or "USDC")
    for (const quote of preferredQuotes) {
      const candidate = `${cleaned}/${quote}`;
      if (markets[candidate]) {
        const m = markets[candidate];
        return {
          venueSymbol: m.symbol,
          base: m.base,
          quote: m.quote,
          notionalCurrency: m.quote,
        };
      }
    }
  }

  // Fallback if markets are not yet loaded: deterministic heuristic per venue
  let base = cleaned;
  const defaultQuote = CRYPTO_VENUES[venue].defaultQuote;
  let quote: string = defaultQuote;

  if (cleaned === 'USDC') {
    base = 'USDC';
    quote = 'USDT';
  } else if (cleaned === 'USDT') {
    base = 'USDT';
    quote = 'USDC';
  } else if (cleaned.length > 4 && cleaned.endsWith('USDT')) {
    base = cleaned.slice(0, -4);
    quote = venue === 'bitvavo' ? 'EUR' : 'USDT';
  } else if (cleaned.length > 4 && cleaned.endsWith('USDC')) {
    base = cleaned.slice(0, -4);
    quote = 'USDC';
  } else if (cleaned.length > 3 && cleaned.endsWith('USD')) {
    base = cleaned.slice(0, -3);
    quote = venue === 'bitvavo' ? 'EUR' : defaultQuote;
  } else if (cleaned.length > 3 && cleaned.endsWith('EUR')) {
    base = cleaned.slice(0, -3);
    quote = 'EUR';
  } else if (cleaned.length > 3 && cleaned.endsWith('KRW')) {
    base = cleaned.slice(0, -3);
    quote = 'KRW';
  }

  // Guard against empty base
  if (!base) base = 'BTC';

  return {
    venueSymbol: `${base}/${quote}`,
    base,
    quote,
    notionalCurrency: quote,
  };
}

/**
 * Convenience helper to resolve the unified CCXT symbol string (e.g. "BTC/USDT" or "BTC/USD")
 */
export function resolveMarketSymbol(venue: CryptoVenue, chartSymbol: string): string {
  return resolveMarket(null, venue, chartSymbol).venueSymbol;
}

const KNOWN_QUOTES = [
  'FDUSD',
  'USDT',
  'USDC',
  'BUSD',
  'TUSD',
  'USD',
  'EUR',
  'KRW',
  'GBP',
  'TRY',
  'JPY',
  'BTC',
  'ETH',
] as const;

/**
 * Formats a clean standard display symbol (e.g. "BTC/USDT" or "BTC/USD")
 */
export function formatNormalizedSymbol(symbol: string): string {
  if (symbol.includes('/')) return symbol.trim().toUpperCase();
  if (symbol.includes('-')) {
    const parts = symbol.split('-');
    if (parts.length >= 2) {
      return `${parts[0].trim().toUpperCase()}/${parts[1].trim().toUpperCase()}`;
    }
  }
  const cleaned = cleanRawSymbol(symbol);
  if (cleaned === 'USDC') {
    return 'USDC/USDT';
  }
  if (cleaned === 'USDT') {
    return 'USDT/USD';
  }
  for (const quote of KNOWN_QUOTES) {
    if (cleaned.length > quote.length && cleaned.endsWith(quote)) {
      return `${cleaned.slice(0, -quote.length)}/${quote}`;
    }
  }
  return `${cleaned}/USDT`;
}

/**
 * Parses symbol into base and quote components.
 */
export function parseNormalizedSymbol(symbol: string): { base: string; quote: string } {
  const formatted = formatNormalizedSymbol(symbol);
  const [base, quote] = formatted.split('/');
  return { base: base || 'BTC', quote: quote || 'USDT' };
}

/**
 * Synthesizes an initial synthetic CCXT Market entry for synchronous seeding 
 * Prevents blocking on REST loadMarkets() and allows WebSocket streams to connect immediately.
 */
export function synthesizeMarketSeed(venue: CryptoVenue, symbol: string): Market {
  const { base, quote } = parseNormalizedSymbol(symbol);
  let id = `${base}${quote}`;
  let lowercaseId = id.toLowerCase();
  let baseId = base;
  let quoteId = quote;

  if (venue === 'okx' || venue === 'bitvavo') {
    id = `${base}-${quote}`;
  } else if (venue === 'cryptocom') {
    id = `${base}_${quote}`;
  } else if (venue === 'htx') {
    id = `${base}${quote}`.toLowerCase();
    lowercaseId = id;
    baseId = base.toLowerCase();
    quoteId = quote.toLowerCase();
  } else if (venue === 'upbit') {
    id = `${quote}-${base}`;
    baseId = quote;
    quoteId = base;
  } else if (venue === 'kraken') {
    if (base === 'BTC' && quote === 'USD') id = 'XXBTZUSD';
    else if (base === 'BTC' && quote === 'USDT') id = 'XBTUSDT';
    else id = `${base}${quote}`;
  }

  return {
    id,
    lowercaseId,
    symbol: `${base}/${quote}`,
    base,
    quote,
    baseId,
    quoteId,
    type: 'spot',
    spot: true,
    active: true,
    info: {},
  } as unknown as Market;
}
