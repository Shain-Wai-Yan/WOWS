/* eslint-disable @typescript-eslint/no-explicit-any -- normalizes untyped Finnhub/Yahoo symbol JSON */
import { NextResponse } from 'next/server';
import {
  exchangeTimezones,
  normalizeExchange,
  preferredSession,
  sessionFromTradingPeriod,
} from '@/lib/exchange-metadata';
import { TtlCache } from '@/lib/route-cache';

const CACHE_TTL = 1 * 60 * 60 * 1000;
// Symbol metadata is stable — let the browser/CDN cache it so resolveSymbol
// (which runs before the first candle request) isn't a fresh round-trip.
const SYMBOL_CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';
// Bounded: one entry per distinct symbol ever requested would otherwise persist
// for the life of the server instance.
const symbolCache = new TtlCache<any>(500, CACHE_TTL);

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

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get('symbol') || '';

  if (!symbol) {
    return NextResponse.json({ s: 'error', errmsg: 'no symbol provided' }, { status: 400 });
  }

  const cached = symbolCache.get(symbol);
  if (cached) {
    console.log(`[Symbols] ✓ Cache HIT: ${symbol}`);
    return NextResponse.json(cached, { headers: { 'Cache-Control': SYMBOL_CACHE_CONTROL } });
  }
  console.log(`[Symbols] Resolving: ${symbol}`);

  let exchange = '';
  let ticker = symbol;
  
  if (symbol.includes(':')) {
    [exchange, ticker] = symbol.split(':');
  }

  const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
  let symbolInfo = null;

  // Function to try Finnhub
  const tryFinnhub = async () => {
    if (!FINNHUB_KEY) return null;
    
    const symbolVariants: string[] = [];
    if (exchange && finnhubSuffixes[exchange]) {
        symbolVariants.push(`${ticker}${finnhubSuffixes[exchange]}`);
    }
    symbolVariants.push(ticker);
    
    console.log(`[Symbols] Trying Finnhub variants for ${symbol}`);
    
    // Try all variants in parallel for maximum speed
    const variantPromises = symbolVariants.map(async (variant) => {
        try {
            const url = `https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(variant)}&token=${FINNHUB_KEY}`;
            const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
            if (res.ok) {
                const data = await res.json();
                if (data && data.ticker) return data;
            }
        } catch (e) {}
        return null;
    });

    try {
        const variantResults = await Promise.all(variantPromises);
        const data = variantResults.find(d => d !== null);
        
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
    } catch (e) {}
    return null;
  };

  // Set when Yahoo reports this symbol's real session/timezone, so the winning
  // resolver can take them even if that resolver was Finnhub.
  let reportedSession: string | null = null;
  let reportedTimezone: string | null = null;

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
                const rawExchange = meta.fullExchangeName || meta.exchangeName || exchange;
                // Canonical code, so the session/timezone lookups below actually hit.
                const exchangeKey = normalizeExchange(rawExchange);
                const resolvedExchange = exchangeKey === 'DEFAULT' ? (rawExchange || 'NASDAQ') : exchangeKey;

                const metaTimezone = typeof meta.exchangeTimezoneName === 'string'
                  ? meta.exchangeTimezoneName
                  : null;
                const metaSession = sessionFromTradingPeriod(meta.currentTradingPeriod?.regular, metaTimezone);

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

  // 3️⃣ Default fallback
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

  symbolCache.set(symbol, symbolInfo);
  console.log(`[Symbols] ✓ Cached: ${symbol}`);

  return NextResponse.json(symbolInfo, { headers: { 'Cache-Control': SYMBOL_CACHE_CONTROL } });
}