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

export type LiveFeed = 'finnhub' | 'binance' | 'none';

export interface FeedRoute {
  feed: LiveFeed;
  /** The symbol as the upstream provider spells it. Empty when `feed` is 'none'. */
  upstream: string;
}

const CRYPTO_PREFIXES = ['BINANCE:', 'COINBASE:', 'BITSTAMP:'];

/**
 * Bases we are willing to read a bare `<BASE>USD` as crypto for.
 *
 * Deliberately a list rather than a pattern: `<X>USD` is also how forex pairs
 * are spelled, so matching the suffix alone would route EURUSD to Binance as
 * EURUSDT. Mirrors the coins named in app/api/tradingview/quote/route.ts.
 */
const CRYPTO_BASES = new Set([
  'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'TRX', 'LINK', 'AVAX',
  'MATIC', 'DOT', 'LTC', 'BCH', 'ATOM', 'UNI', 'ETC', 'XLM', 'NEAR', 'FIL',
]);

/** Exchange prefixes that still denote a US-listed equity once stripped. */
const US_EQUITY_PREFIXES = ['NASDAQ:', 'NYSE:', 'AMEX:', 'ARCA:', 'BATS:', 'OTC:'];

/** Binance spells every pair against USDT; `BTCUSD` and bare `BTC` both mean BTCUSDT. */
function toBinancePair(raw: string): string {
  let t = raw.toUpperCase();
  for (const p of CRYPTO_PREFIXES) {
    if (t.startsWith(p)) { t = t.slice(p.length); break; }
  }
  t = t.replace(/[-/]/g, '');
  if (t.endsWith('USDT')) return t;
  if (t.endsWith('USD')) return `${t.slice(0, -3)}USDT`;
  return `${t}USDT`;
}

function isCrypto(symbol: string): boolean {
  const s = symbol.toUpperCase();
  if (CRYPTO_PREFIXES.some((p) => s.startsWith(p))) return true;

  const bare = s.replace(/[-/]/g, '');
  if (bare.endsWith('USDT')) return true;
  if (bare.endsWith('USD') && CRYPTO_BASES.has(bare.slice(0, -3))) return true;
  return CRYPTO_BASES.has(bare);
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
