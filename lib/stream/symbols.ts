/**
 * Maps a chart symbol onto the live feed that can actually carry it.
 *
 * Shared by the browser and by services/stream-worker, because both need the
 * same answer for different reasons: the client uses it to avoid opening a
 * stream for a symbol nothing can serve, and the worker uses it to pick an
 * upstream connection.
 *
 * The free Finnhub tier covers US equities only — an exchange-suffixed symbol
 * (`AIR.PA`, `VOD.L`) has no live feed here and is classified `none` so the
 * chart stays on its 60s poll rather than waiting for ticks that never arrive.
 */

import { CRYPTO_VENUES, isCryptoVenue, type CryptoVenue } from '../market-engine/types.ts';

export type LiveFeed = 'finnhub' | 'binance' | 'none';

export interface FeedRoute {
  feed: LiveFeed;
  /** The symbol as the upstream provider spells it. Empty when `feed` is 'none'. */
  upstream: string;
}

const CRYPTO_PREFIXES = [...Object.keys(CRYPTO_VENUES).map((venue) => `${venue.toUpperCase()}:`), 'BITSTAMP:'];

/**
 * Bases we are willing to read a bare `<BASE>USD` as crypto for.
 *
 * Deliberately a list rather than a pattern: `<X>USD` is also how forex pairs
 * are spelled, so matching the suffix alone would route EURUSD to Binance as
 * EURUSDT. Mirrors the coins named in app/api/tradingview/quote/route.ts.
 */
export const CRYPTO_BASES = new Set([
  'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'TRX', 'LINK', 'AVAX',
  'MATIC', 'DOT', 'LTC', 'BCH', 'ATOM', 'UNI', 'ETC', 'XLM', 'NEAR', 'FIL',
  'PEPE', 'SHIB', 'SUI', 'RENDER', 'TAO', 'FET', 'INJ', 'TIA', 'APT', 'WIF',
  'FLOKI', 'BONK', 'KAS', 'ICP', 'HBAR', 'ARB', 'OP', 'SEI', 'AAVE', 'MKR',
  'CRV', 'LDO', 'PENDLE', 'JUP', 'RAY', 'PYTH', 'ENA', 'TON',
  'USDC', 'USDT', 'DAI', 'FDUSD', 'TUSD', 'PYUSD', 'USDE',
]);

/** Exchange prefixes that still denote a US-listed equity once stripped. */
const US_EQUITY_PREFIXES = ['NASDAQ:', 'NYSE:', 'AMEX:', 'ARCA:', 'BATS:', 'OTC:'];

const FOREX_FIAT_CURRENCIES = new Set(['EUR', 'GBP', 'AUD', 'NZD', 'CAD', 'CHF', 'JPY']);

/** Binance spells every pair against USDT; `BTCUSD` and bare `BTC` both mean BTCUSDT. */
function toBinancePair(raw: string): string {
  let t = raw.toUpperCase();
  for (const p of CRYPTO_PREFIXES) {
    if (t.startsWith(p)) { t = t.slice(p.length); break; }
  }
  t = t.replace(/[-/]/g, '');
  if (t === 'USDC' || t === 'USDT') return 'USDCUSDT';
  if (t.length > 4 && t.endsWith('USDT')) return t;
  if (t.length > 4 && t.endsWith('USDC')) return `${t.slice(0, -4)}USDT`;
  if (t.length > 3 && t.endsWith('USD')) return `${t.slice(0, -3)}USDT`;
  return `${t}USDT`;
}

export function isCrypto(symbol: string): boolean {
  const s = symbol.toUpperCase();
  if (CRYPTO_PREFIXES.some((p) => s.startsWith(p))) return true;

  const bare = s.replace(/[-/]/g, '');
  if (bare === 'USDC' || bare === 'USDT') return true;
  if (bare.endsWith('USDT') || bare.endsWith('USDC') || bare.endsWith('FDUSD')) return true;
  if (bare.endsWith('USD')) {
    const candidateBase = bare.slice(0, -3);
    if (FOREX_FIAT_CURRENCIES.has(candidateBase)) return false;
    if (CRYPTO_BASES.has(candidateBase)) return true;
    return candidateBase.length >= 2 && candidateBase.length <= 10;
  }
  return CRYPTO_BASES.has(bare);
}

/**
 * Extracts normalized crypto venue and pair from arbitrary symbol input.
 * Default venue is OKX for maximum global reliability without IP blocks.
 */
export function detectCryptoVenueAndSymbol(raw: string): {
  isCrypto: boolean;
  venue: CryptoVenue;
  symbol: string;
  supportsDirectMarketData: boolean;
} {
  let s = (raw ?? '').trim().toUpperCase();
  let venue: CryptoVenue = 'okx';
  let supportsDirectMarketData = true;
  let hasExplicitVenue = false;

  const prefixEnd = s.indexOf(':');
  if (prefixEnd > 0) {
    const candidate = s.slice(0, prefixEnd).toLowerCase();
    if (isCryptoVenue(candidate)) {
      venue = candidate;
      s = s.slice(prefixEnd + 1);
      supportsDirectMarketData = CRYPTO_VENUES[venue].browserMarketData;
      hasExplicitVenue = true;
    } else if (candidate === 'bitstamp') {
      s = s.slice(prefixEnd + 1);
      supportsDirectMarketData = false;
      hasExplicitVenue = true;
    }
  }

  const crypt = hasExplicitVenue || isCrypto(s);
  if (!crypt) {
    return { isCrypto: false, venue, symbol: s, supportsDirectMarketData: false };
  }

  let cleanPair = s.replace(/[-_]/g, '/');
  if (!cleanPair.includes('/')) {
    if (cleanPair === 'USDC') {
      cleanPair = 'USDC/USDT';
    } else if (cleanPair === 'USDT') {
      cleanPair = 'USDC/USDT';
    } else if (cleanPair.length > 4 && cleanPair.endsWith('USDT')) {
      cleanPair = `${cleanPair.slice(0, -4)}/USDT`;
    } else if (cleanPair.length > 4 && cleanPair.endsWith('USDC')) {
      cleanPair = `${cleanPair.slice(0, -4)}/USDC`;
    } else if (cleanPair.length > 3 && cleanPair.endsWith('USD')) {
      cleanPair = `${cleanPair.slice(0, -3)}/${CRYPTO_VENUES[venue].defaultQuote}`;
    } else if (cleanPair.length > 3 && (cleanPair.endsWith('EUR') || cleanPair.endsWith('KRW'))) {
      cleanPair = `${cleanPair.slice(0, -3)}/${cleanPair.slice(-3)}`;
    } else {
      cleanPair = `${cleanPair}/${CRYPTO_VENUES[venue].defaultQuote}`;
    }
  }

  return {
    isCrypto: true,
    venue,
    symbol: cleanPair,
    supportsDirectMarketData,
  };
}


/**
 * Which live feed, if any, can serve this chart symbol.
 *
 * Returns `none` rather than guessing for anything outside US equities and the
 * crypto pairs above — a wrong guess costs one of the 50 symbol slots per
 * Finnhub connection and yields nothing.
 */
export function routeSymbol(chartSymbol: string): FeedRoute {
  const raw = (chartSymbol ?? '').trim();
  if (!raw) return { feed: 'none', upstream: '' };

  if (isCrypto(raw)) {
    const pair = toBinancePair(raw);
    // Guard against a prefix-only or otherwise empty base surviving the mapping.
    return pair.length > 4 ? { feed: 'binance', upstream: pair } : { feed: 'none', upstream: '' };
  }

  let t = raw.toUpperCase();
  for (const p of US_EQUITY_PREFIXES) {
    if (t.startsWith(p)) { t = t.slice(p.length); break; }
  }

  // Any surviving prefix is a non-US exchange, and a dot suffix is the same
  // thing spelled the other way round. Neither is on the free tier.
  if (t.includes(':') || t.includes('.')) return { feed: 'none', upstream: '' };

  // US tickers are letters, optionally with a class suffix (`BRK-B`). Anything
  // else — indices (`^GSPC`), futures, malformed input — has no free feed.
  if (!/^[A-Z]{1,5}(-[A-Z])?$/.test(t)) return { feed: 'none', upstream: '' };

  return { feed: 'finnhub', upstream: t };
}

/** Whether a chart symbol can be streamed at all, for callers that only need the verdict. */
export function isStreamable(chartSymbol: string): boolean {
  return routeSymbol(chartSymbol).feed !== 'none';
}
