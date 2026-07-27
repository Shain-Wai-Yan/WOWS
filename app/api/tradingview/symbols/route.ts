/* eslint-disable @typescript-eslint/no-explicit-any -- normalizes untyped Finnhub/Yahoo symbol JSON */
import { NextResponse } from 'next/server';

const CACHE_TTL = 1 * 60 * 60 * 1000;
// Symbol metadata is stable — let the browser/CDN cache it so resolveSymbol
// (which runs before the first candle request) isn't a fresh round-trip.
const SYMBOL_CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';
const symbolCache = new Map<string, { data: any; timestamp: number }>();

const exchangeSessions: { [key: string]: string } = {
  'NASDAQ': '0930-1600', 'NYSE': '0930-1600', 'ARCA': '0930-1600', 'AMEX': '0930-1600',
  'BATS': '0930-1600', 'OTC': '0930-1600', 'BINANCE': '24x7', 'COINBASE': '24x7',
  'EURONEXT': '0900-1730', 'XETRA': '0800-2200', 'FWB': '0800-2200', 'LSE': '0800-1630',
  'VIE': '0900-1730', 'TSE': '0900-1500', 'TSX': '0930-1600', 'TSXV': '0930-1600',
  'BOVESPA': '1000-1755', 'BMV': '0830-1500', 'SGX': '0900-1700', 'SSE': '0930-1500',
  'SZSE': '0930-1500', 'HKEX': '0930-1600', 'IDX': '0900-1600', 'KRX': '0900-1530',
  'TWSE': '0900-1330', 'TASE': '0930-1702', 'STO': '0900-1730', 'OSL': '0900-1625',
  'NSE': '0915-1530', 'BSE': '0915-1530', 'ATHEN': '1000-1720', 'BURSA': '0900-1700',
  'SET': '1000-1640', 'SIX': '0900-1730', 'CPH': '0900-1700', 'HEL': '1000-1830',
  'ICE': '0915-1616', 'ASX': '1000-1600', 'JSE': '0900-1700', 'DEFAULT': '24x7',
};

/**
 * The timezone each session above is expressed in. These two maps must be kept in
 * step: a session of '0930-1600' is meaningless without knowing it means 09:30 in
 * New York, not UTC. The charting library uses the pair to place intraday session
 * boundaries and to compute the bar-close countdown.
 */
const exchangeTimezones: { [key: string]: string } = {
  'NASDAQ': 'America/New_York', 'NYSE': 'America/New_York', 'ARCA': 'America/New_York',
  'AMEX': 'America/New_York', 'BATS': 'America/New_York', 'OTC': 'America/New_York',
  'BINANCE': 'Etc/UTC', 'COINBASE': 'Etc/UTC',
  'EURONEXT': 'Europe/Paris', 'XETRA': 'Europe/Berlin', 'FWB': 'Europe/Berlin',
  'LSE': 'Europe/London', 'VIE': 'Europe/Vienna', 'TSE': 'Asia/Tokyo',
  'TSX': 'America/Toronto', 'TSXV': 'America/Toronto', 'BOVESPA': 'America/Sao_Paulo',
  'BMV': 'America/Mexico_City', 'SGX': 'Asia/Singapore', 'SSE': 'Asia/Shanghai',
  'SZSE': 'Asia/Shanghai', 'HKEX': 'Asia/Hong_Kong', 'IDX': 'Asia/Jakarta',
  'KRX': 'Asia/Seoul', 'TWSE': 'Asia/Taipei', 'TASE': 'Asia/Jerusalem',
  'STO': 'Europe/Stockholm', 'OSL': 'Europe/Oslo', 'NSE': 'Asia/Kolkata',
  'BSE': 'Asia/Kolkata', 'ATHEN': 'Europe/Athens', 'BURSA': 'Asia/Kuala_Lumpur',
  'SET': 'Asia/Bangkok', 'SIX': 'Europe/Zurich', 'CPH': 'Europe/Copenhagen',
  'HEL': 'Europe/Helsinki', 'ICE': 'Atlantic/Reykjavik', 'ASX': 'Australia/Sydney',
  'JSE': 'Africa/Johannesburg', 'DEFAULT': 'Etc/UTC',
};

/**
 * Upstream exchange names are human-readable and inconsistent — Yahoo's
 * `price.exchangeName` yields "NASDAQ NMS - GLOBAL MARKET", "NasdaqGS", "Tokyo";
 * Finnhub yields its own set. Both session and timezone maps above are keyed on
 * canonical codes, so without this every lookup fell through to DEFAULT and every
 * stock was reported as a 24x7 symbol in UTC.
 *
 * Ordered most-specific-first: the first substring hit wins.
 */
const exchangeAliases: [RegExp, string][] = [
  [/NASDAQ|NMS|NGM|NCM|NASD/i, 'NASDAQ'],
  [/NYSE\s*ARCA|ARCA/i, 'ARCA'],
  [/NYSE\s*(MKT|AMERICAN)|AMEX/i, 'AMEX'],
  [/NYSE|NEW YORK/i, 'NYSE'],
  [/BATS|CBOE/i, 'BATS'],
  [/OTC|PINK/i, 'OTC'],
  [/XETRA/i, 'XETRA'],
  [/FRANKFURT|BOERSE/i, 'FWB'],
  [/LONDON|\bLSE\b/i, 'LSE'],
  [/PARIS|AMSTERDAM|BRUSSELS|LISBON|MILAN|EURONEXT/i, 'EURONEXT'],
  [/SWISS|\bSIX\b|ZURICH/i, 'SIX'],
  [/VIENNA/i, 'VIE'],
  [/STOCKHOLM/i, 'STO'],
  [/COPENHAGEN/i, 'CPH'],
  [/HELSINKI/i, 'HEL'],
  [/OSLO/i, 'OSL'],
  [/ATHENS/i, 'ATHEN'],
  [/TORONTO|\bTSX\b/i, 'TSX'],
  [/VENTURE|TSXV/i, 'TSXV'],
  [/SAO PAULO|SAO PAOLO|BOVESPA|\bB3\b/i, 'BOVESPA'],
  [/MEXICO/i, 'BMV'],
  [/TOKYO/i, 'TSE'],
  [/HONG KONG|HKEX/i, 'HKEX'],
  [/SHANGHAI/i, 'SSE'],
  [/SHENZHEN/i, 'SZSE'],
  [/KOREA|\bKSE\b|KOSDAQ/i, 'KRX'],
  [/TAIWAN/i, 'TWSE'],
  [/SINGAPORE|\bSGX\b/i, 'SGX'],
  [/JAKARTA|INDONESIA/i, 'IDX'],
  [/KUALA LUMPUR|KLSE|BURSA/i, 'BURSA'],
  [/THAIL|BANGKOK/i, 'SET'],
  [/NATIONAL STOCK EXCHANGE|\bNSE\b/i, 'NSE'],
  [/BOMBAY|\bBSE\b/i, 'BSE'],
  [/TEL AVIV|TASE/i, 'TASE'],
  [/JOHANNESBURG|\bJSE\b/i, 'JSE'],
  [/AUSTRALIAN|\bASX\b|SYDNEY/i, 'ASX'],
  [/BINANCE/i, 'BINANCE'],
  [/COINBASE|\bCCC\b|CRYPTO/i, 'COINBASE'],
];

function normalizeExchange(raw: string | undefined): string {
  if (!raw) return 'DEFAULT';
  const trimmed = raw.trim();
  if (exchangeSessions[trimmed.toUpperCase()]) return trimmed.toUpperCase();
  for (const [pattern, code] of exchangeAliases) {
    if (pattern.test(trimmed)) return code;
  }
  return 'DEFAULT';
}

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

function cleanYahooSymbol(symbol: string): string {
  const suffixes = [
    '.PA', '.AS', '.BR', '.LS', '.MI', '.OL', '.DE', '.F', '.L',
    '.VI', '.HK', '.T', '.TO', '.V', '.SA', '.MX', '.SI', '.SS',
    '.SZ', '.JK', '.KS', '.TW', '.TA', '.ST', '.NS', '.BO', '.EL',
    '.KL', '.BK', '.SW', '.AT', '.MT', '.BA', '.CR', '.IS', '.CO',
    '.HE', '.IR', '.IC', '.PR', '.UR', '.AX',
  ];
  
  for (const suffix of suffixes) {
    if (symbol.toUpperCase().endsWith(suffix)) {
      return symbol.slice(0, -suffix.length);
    }
  }
  return symbol;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get('symbol') || '';

  if (!symbol) {
    return NextResponse.json({ s: 'error', errmsg: 'no symbol provided' }, { status: 400 });
  }

  const cachedEntry = symbolCache.get(symbol);
  if (cachedEntry && (Date.now() - cachedEntry.timestamp < CACHE_TTL)) {
    console.log(`[Symbols] ✓ Cache HIT: ${symbol}`);
    return NextResponse.json(cachedEntry.data, { headers: { 'Cache-Control': SYMBOL_CACHE_CONTROL } });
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
                session: isCrypto ? '24x7' : (exchangeSessions[exchangeKey] || exchangeSessions['DEFAULT']),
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

  // Function to try Yahoo
  const tryYahoo = async () => {
    console.log(`[Symbols] Trying Yahoo for ${ticker}`);
    try {
        const yahooTicker = cleanYahooSymbol(ticker);
        const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(yahooTicker)}?modules=price,summaryProfile,quoteType`;
        
        const res = await fetch(url, { 
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(5000),
        });
        
        if (res.ok) {
            const data = await res.json();
            const result = data.quoteSummary?.result?.[0];
            
            if (result && result.price) {
                const price = result.price;
                const isCrypto = price.quoteType === 'CRYPTOCURRENCY';
                const rawExchange = price.exchangeName || exchange;
                // Canonical code, so the session/timezone lookups below actually hit.
                const exchangeKey = normalizeExchange(rawExchange);
                const resolvedExchange = exchangeKey === 'DEFAULT' ? (rawExchange || 'NASDAQ') : exchangeKey;
                const priceValue = price.regularMarketPrice?.raw;

                return {
                    name: price.longName || price.shortName || symbol,
                    ticker: symbol,
                    description: price.longName || symbol,
                    exchange: resolvedExchange,
                    type: isCrypto ? 'crypto' : 'stock',
                    session: isCrypto ? '24x7' : (exchangeSessions[exchangeKey] || exchangeSessions['DEFAULT']),
                    timezone: isCrypto ? 'Etc/UTC' : (exchangeTimezones[exchangeKey] || exchangeTimezones['DEFAULT']),
                    minmov: 1,
                    pricescale: guessPriceScale(priceValue),
                    has_intraday: true,
                    has_daily: true,
                    has_weekly_and_monthly: true,
                    supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
                    currency_code: price.currency,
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

  symbolCache.set(symbol, { data: symbolInfo, timestamp: Date.now() });
  console.log(`[Symbols] ✓ Cached: ${symbol}`);

  return NextResponse.json(symbolInfo, { headers: { 'Cache-Control': SYMBOL_CACHE_CONTROL } });
}