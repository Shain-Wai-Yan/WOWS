/* eslint-disable @typescript-eslint/no-explicit-any -- normalizes untyped Finnhub/Yahoo symbol JSON */
import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { curatedChartSymbol } from '@/lib/curated-chart-symbol';
import {
  exchangeTimezones,
  normalizeExchange,
  preferredSession,
  sessionFromTradingPeriod,
} from '@/lib/exchange-metadata';
import { TtlCache } from '@/lib/route-cache';
import { chartInstrumentLogoUrl } from '@/lib/symbol-logo';

const CACHE_TTL = 1 * 60 * 60 * 1000;
// Symbol metadata is stable — let the browser/CDN cache it so resolveSymbol
// (which runs before the first candle request) isn't a fresh round-trip.
const SYMBOL_CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';
// Bounded: one entry per distinct symbol ever requested would otherwise persist
// for the life of the server instance.
const symbolCache = new TtlCache<any>(500, CACHE_TTL);
const partialSymbolCache = new TtlCache<any>(200, 60_000);

const finnhubSuffixes: { [key: string]: string } = {
  'EURONEXT': '.PA', 'LSE': '.L', 'FWB': '.F', 'XETRA': '.DE', 'TSE': '.T',
  'SSE': '.SS', 'SZSE': '.SZ', 'HKEX': '.HK', 'ASX': '.AX', 'TSX': '.TO',
  'TSXV': '.V', 'SIX': '.SW', 'OSL': '.OL', 'BME': '.MC', 'NSE': '.NS',
  'BSE': '.BO', 'KRX': '.KS', 'JSE': '.JO', 'BOVESPA': '.SA', 'BMV': '.MX',
  'TWSE': '.TW', 'VIE': '.VI', 'SGX': '.SI', 'BURSA': '.KL', 'SET': '.BK',
  'ATHEN': '.EL', 'TASE': '.TA', 'STO': '.ST', 'CPH': '.CO', 'HEL': '.HE',
  'ICE': '.IC',
};

function guessPriceScale(price: number | null): number {
  if (price === null || isNaN(price)) return 100;
  if (price < 0.01) return 100000000;
  if (price < 0.1) return 10000000;
  if (price < 1) return 1000000;
  if (price < 10) return 10000;
  return 100;
}

import { detectCryptoVenueAndSymbol } from '@/lib/stream/symbols';
import { cleanRawSymbol } from '@/lib/market-engine/market-resolver';

function guessCryptoPriceScale(symbol: string): number {
  const clean = cleanRawSymbol(symbol);
  let base = clean;
  if (clean === 'USDC' || clean === 'USDT') base = clean;
  else if (clean.length > 4 && clean.endsWith('USDT')) base = clean.slice(0, -4);
  else if (clean.length > 4 && clean.endsWith('USDC')) base = clean.slice(0, -4);
  else if (clean.length > 3 && clean.endsWith('USD')) base = clean.slice(0, -3);

  const stablecoins = new Set(['USDC', 'USDT', 'DAI', 'FDUSD', 'TUSD', 'PYUSD', 'USDE', 'BUSD']);
  if (stablecoins.has(base)) return 10000; // 4 decimals (e.g. 1.0002)

  // Micro-cap or meme coins with sub-cent prices (< $0.001) need 8 decimals
  const microMemeCoins = new Set([
    'PEPE', 'SHIB', 'BONK', 'FLOKI', 'LUNC', 'SATS', 'BTT', 'BABYDOGE', 'LADYS',
    'TURBO', 'MEME', 'MOG', 'NEIRO', 'CAT', 'DOGS', 'NOT', 'HAMSTR', 'HMSTR',
  ]);
  if (microMemeCoins.has(base)) return 100000000; // 8 decimals (0.00000001)

  // Sub-dollar coins (< $1.00) need 4 to 6 decimals
  const subDollarCoins = new Set([
    'DOGE', 'ADA', 'XRP', 'TRX', 'MATIC', 'POL', 'GALA', 'CHZ', 'VET', 'ONE',
    'ALGO', 'FTM', 'HBAR', 'JASMY', 'KAS', 'CRV', 'PYTH', 'ZIL', 'SAND', 'MANA',
    'CVC', 'CREAM', 'IOST', 'HOT', 'ANKR', 'KEY', 'DENT', 'REEF', 'XLM', 'SUI',
  ]);
  if (subDollarCoins.has(base)) return 10000; // 4 decimals (0.0001)

  // Large-cap high-price coins (> $50) are best formatted with 2 decimals
  const highPriceCoins = new Set([
    'BTC', 'ETH', 'BNB', 'SOL', 'BCH', 'LTC', 'AAVE', 'MKR', 'AVAX', 'QNT', 'TAO',
  ]);
  if (highPriceCoins.has(base)) return 100;

  // Default for all other crypto: 4 decimals (0.0001)
  return 10000;
}

async function resolveSymbolMetadata(symbol: string, curated?: string) {
  console.log(`[Symbols] Resolving: ${symbol}`);

  let exchange = '';
  let ticker = symbol;
  if (symbol.includes(':')) {
    [exchange, ticker] = symbol.split(':');
  }
  if (curated) ticker = curated;

  // Direct high-fidelity resolution for Crypto symbols
  const upperExchange = exchange.toUpperCase();
  const isExplicitCryptoExchange = upperExchange === 'BINANCE' || upperExchange === 'OKX' || upperExchange === 'COINBASE';
  const cryptoInfo = detectCryptoVenueAndSymbol(symbol);

  if (isExplicitCryptoExchange || cryptoInfo.isCrypto) {
    const resolvedExchange = isExplicitCryptoExchange ? upperExchange : cryptoInfo.venue.toUpperCase();
    const cleanSym = cleanRawSymbol(ticker);
    let base = cleanSym;
    let quote = 'USDT';
    if (cleanSym === 'USDC') {
      base = 'USDC';
      quote = upperExchange === 'COINBASE' || upperExchange === 'KRAKEN' ? 'USD' : 'USDT';
    } else if (cleanSym === 'USDT') {
      base = 'USDT';
      quote = upperExchange === 'COINBASE' || upperExchange === 'KRAKEN' ? 'USD' : 'USDC';
    } else if (cleanSym.length > 4 && cleanSym.endsWith('USDT')) {
      base = cleanSym.slice(0, -4);
      quote = 'USDT';
    } else if (cleanSym.length > 4 && cleanSym.endsWith('USDC')) {
      base = cleanSym.slice(0, -4);
      quote = 'USDC';
    } else if (cleanSym.length > 3 && cleanSym.endsWith('USD')) {
      base = cleanSym.slice(0, -3);
      quote = 'USD';
    } else if (cleanSym.length > 3 && cleanSym.endsWith('EUR')) {
      base = cleanSym.slice(0, -3);
      quote = 'EUR';
    } else if (cleanSym.length > 5 && cleanSym.endsWith('FDUSD')) {
      base = cleanSym.slice(0, -5);
      quote = 'FDUSD';
    }

    const pricescale = guessCryptoPriceScale(symbol);

    const logoUrl = chartInstrumentLogoUrl(base, 'crypto');

    const symbolInfo = {
      name: symbol,
      ticker: symbol,
      description: `${base}/${quote}`,
      exchange: resolvedExchange,
      type: 'crypto',
      session: '24x7',
      timezone: 'Etc/UTC',
      minmov: 1,
      pricescale,
      has_intraday: true,
      has_daily: true,
      has_weekly_and_monthly: true,
      supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
      currency_code: quote,
      logo_urls: [logoUrl],
    };

    return { info: symbolInfo, verified: false, fallback: false };
  }

  const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
  let symbolInfo = null;
  let reportedSession: string | null = null;
  let reportedTimezone: string | null = null;
  let yahooVerifiedListing = false;

  // Function to try Finnhub
  const tryFinnhub = async () => {
    if (!FINNHUB_KEY) return null;
    
    const symbolVariants: string[] = [];
    if (!curated && exchange && finnhubSuffixes[exchange]) {
        symbolVariants.push(`${ticker}${finnhubSuffixes[exchange]}`);
    }
    symbolVariants.push(ticker);
    
    console.log(`[Symbols] Trying Finnhub variants for ${symbol}`);
    
    // Try all variants in parallel for maximum speed
    const variantPromises = symbolVariants.map(async (variant) => {
        try {
            const url = `https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(variant)}`;
            const res = await fetch(url, { headers: { 'X-Finnhub-Token': FINNHUB_KEY }, signal: AbortSignal.timeout(4000) });
            if (res.ok) {
                const data = await res.json();
                if (data && data.ticker) return data;
            }
        } catch {}
        return null;
    });

    try {
        const variantResults = await Promise.all(variantPromises);
        const data = variantResults.find(d => d !== null && (!curated || String(d.ticker).toUpperCase() === curated));
        
        if (data) {
            const isCrypto = data.finnhubIndustry === 'Crypto' || 
                           (data.exchange && data.exchange.toUpperCase().includes('CRYPTO'));
            const rawExchange = data.exchange || exchange;
            // Canonical code, so the session/timezone lookups below actually hit.
            const exchangeKey = normalizeExchange(rawExchange);
            const resolvedExchange = exchangeKey === 'DEFAULT' ? (rawExchange || 'NASDAQ') : exchangeKey;
            return {
                name: data.name || symbol,
                ticker: symbol,
                description: data.name || symbol,
                exchange: resolvedExchange,
                logo: data.logo,
                type: isCrypto ? 'crypto' : 'stock',
                session: isCrypto ? '24x7' : preferredSession(exchangeKey, null),
                timezone: isCrypto ? 'Etc/UTC' : (exchangeTimezones[exchangeKey] || exchangeTimezones['DEFAULT']),
                minmov: 1,
                pricescale: 100,
                has_intraday: true,
                has_daily: true,
                has_weekly_and_monthly: true,
                supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
                currency_code: data.currency,
            };
        }
    } catch {}
    return null;
  };

  // Set when Yahoo reports this symbol's real session/timezone, so the winning
  // resolver can take them even if that resolver was Finnhub.

  // Function to try Yahoo
  const tryYahoo = async () => {
    const yahooTicker = ticker.endsWith('USDT') ? `${ticker.slice(0, -4)}-USD` : ticker;
    console.log(`[Symbols] Trying Yahoo for ${yahooTicker} (from ${ticker})`);
    try {
        // v8/chart rather than v10/quoteSummary: the latter now answers 401 without
        // an authenticated crumb, for every symbol. This endpoint also carries the
        // exchange's IANA timezone and the day's actual trading period, which the
        // per-exchange maps only approximate.
        //
        // The exchange suffix must be preserved here — "SHEL.L" is the London
        // listing, "SHEL" is a different security, and "7203" is not a ticker at all.
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooTicker)}?interval=1d&range=5d`;

        const res = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(5000),
        });

        if (res.ok) {
            const data = await res.json();
            const meta = data?.chart?.result?.[0]?.meta;

            if (meta) {
                const isCrypto = meta.instrumentType === 'CRYPTOCURRENCY';
                const rawExchange = (curated ? '' : exchange) || meta.fullExchangeName || meta.exchangeName || exchange;
                // Canonical code, so the session/timezone lookups below actually hit.
                const exchangeKey = normalizeExchange(rawExchange);
                const resolvedExchange = exchangeKey === 'DEFAULT' ? (rawExchange || 'NASDAQ') : exchangeKey;

                const metaTimezone = typeof meta.exchangeTimezoneName === 'string'
                  ? meta.exchangeTimezoneName
                  : null;
                const metaSession = sessionFromTradingPeriod(meta.currentTradingPeriod?.regular, metaTimezone);
                yahooVerifiedListing = !isCrypto && typeof meta.symbol === 'string'
                    && meta.symbol.toUpperCase() === curated && Boolean(metaTimezone && meta.currency);

                if (!isCrypto) {
                  reportedTimezone = metaTimezone;
                  reportedSession = metaSession;
                }

                return {
                    name: meta.longName || meta.shortName || symbol,
                    ticker: symbol,
                    description: meta.longName || meta.shortName || symbol,
                    exchange: resolvedExchange,
                    type: isCrypto ? 'crypto' : 'stock',
                    // Real metadata first; the maps are the fallback.
                    session: isCrypto ? '24x7' : preferredSession(exchangeKey, metaSession),
                    timezone: isCrypto ? 'Etc/UTC' : (metaTimezone || exchangeTimezones[exchangeKey] || exchangeTimezones['DEFAULT']),
                    minmov: 1,
                    pricescale: guessPriceScale(meta.regularMarketPrice ?? null),
                    has_intraday: true,
                    has_daily: true,
                    has_weekly_and_monthly: true,
                    supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
                    currency_code: meta.currency,
                };
            }
        }
    } catch (e) {
        console.error(`[Symbols] Yahoo error for ${ticker}:`, e);
    }
    return null;
  };

  // Run both in parallel and pick the first successful result
  const results = await Promise.all([tryFinnhub(), tryYahoo()]);
  symbolInfo = results.find(r => r !== null);

  // Finnhub wins on identity (it carries a logo), but it has no session or
  // timezone of its own — those came from the per-exchange maps. Where Yahoo
  // reported the symbol's actual values, prefer them.
  if (symbolInfo && symbolInfo.type !== 'crypto') {
    if (reportedSession) symbolInfo.session = reportedSession;
    if (reportedTimezone) symbolInfo.timezone = reportedTimezone;
  }

  const fallback = !symbolInfo;
  if (!symbolInfo) {
    console.log(`[Symbols] ✗ All resolvers failed for ${symbol}, using default`);
    symbolInfo = {
      name: symbol,
      ticker: symbol,
      description: symbol,
      exchange: exchange || 'NASDAQ',
      type: 'stock',
      session: '24x7',
      timezone: 'Etc/UTC',
      minmov: 1,
      pricescale: 100,
      has_intraday: true,
      has_daily: true,
      has_weekly_and_monthly: true,
      supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
    };
  }

  return {
    info: symbolInfo,
    verified: yahooVerifiedListing,
    fallback,
  };
}

class UnverifiedSymbol extends Error {
  constructor(readonly result: Awaited<ReturnType<typeof resolveSymbolMetadata>>) {
    super('Symbol metadata could not be verified');
  }
}

const readVerifiedSymbol = unstable_cache(async (symbol: string, curated: string) => {
  const result = await resolveSymbolMetadata(symbol, curated);
  if (!result.verified) throw new UnverifiedSymbol(result);
  return result;
}, ['tradingview-verified-symbol-v1'], { revalidate: 3600 });

async function getSymbolMetadata(symbol: string, curated: string | undefined) {
  if (!curated) return resolveSymbolMetadata(symbol);
  try {
    return await readVerifiedSymbol(symbol, curated);
  } catch (error) {
    if (error instanceof UnverifiedSymbol) return error.result;
    return resolveSymbolMetadata(symbol, curated);
  }
}

export async function GET(request: Request) {
  const symbol = new URL(request.url).searchParams.get('symbol')?.trim().toUpperCase();
  if (!symbol) {
    return NextResponse.json({ s: 'error', errmsg: 'no symbol provided' }, { status: 400 });
  }

  const cached = symbolCache.get(symbol);
  if (cached) return NextResponse.json(cached, { headers: { 'Cache-Control': SYMBOL_CACHE_CONTROL } });

  const partial = partialSymbolCache.get(symbol);
  if (partial) return partialSymbolResponse(partial);

  const curated = curatedChartSymbol(symbol);
  const { info, verified, fallback } = await getSymbolMetadata(symbol, curated);
  if (fallback || (curated && !verified)) {
    partialSymbolCache.set(symbol, info);
    return partialSymbolResponse(info);
  }
  symbolCache.set(symbol, info);
  return NextResponse.json(info, { headers: { 'Cache-Control': SYMBOL_CACHE_CONTROL } });
}

function partialSymbolResponse(info: unknown) {
  return NextResponse.json(info, { headers: { 'Cache-Control': 'no-store', 'X-Symbol-Cache': 'FALLBACK' } });
}
