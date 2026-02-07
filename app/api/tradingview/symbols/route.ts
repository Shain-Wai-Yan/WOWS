import { NextResponse } from 'next/server';

const CACHE_TTL = 1 * 60 * 60 * 1000;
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
    return NextResponse.json(cachedEntry.data);
  }
  console.log(`[Symbols] Resolving: ${symbol}`);

  let exchange = '';
  let ticker = symbol;
  
  if (symbol.includes(':')) {
    [exchange, ticker] = symbol.split(':');
  }

  const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
  let symbolInfo = null;

  // 1️⃣ Try Finnhub
  if (FINNHUB_KEY) {
    const symbolVariants: string[] = [];
    
    if (exchange && finnhubSuffixes[exchange]) {
      symbolVariants.push(`${ticker}${finnhubSuffixes[exchange]}`);
    }
    
    symbolVariants.push(ticker);
    
    for (const suffix of Object.values(finnhubSuffixes)) {
      symbolVariants.push(`${ticker}${suffix}`);
    }

    console.log(`[Symbols] Trying Finnhub variants for ${symbol}`);
    
    for (const variant of symbolVariants) {
      try {
        const url = `https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(variant)}&token=${FINNHUB_KEY}`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);
        
        if (res.ok) {
          const data = await res.json();
          if (data && data.ticker) {
            console.log(`[Symbols] ✓ Finnhub resolved: ${variant}`);
            
            const isCrypto = data.finnhubIndustry === 'Crypto' || 
                           (data.exchange && data.exchange.toUpperCase().includes('CRYPTO'));
            const resolvedExchange = data.exchange || exchange || 'NASDAQ';
            const session = isCrypto ? '24x7' : (exchangeSessions[resolvedExchange] || exchangeSessions['DEFAULT']);

            symbolInfo = {
              name: data.name || symbol,
              ticker: symbol,
              description: data.name || symbol,
              exchange: resolvedExchange,
              logo: data.logo,
              type: isCrypto ? 'crypto' : 'stock',
              session: session,
              timezone: 'Etc/UTC',
              minmov: 1,
              pricescale: 100,
              has_intraday: true,
              has_daily: true,
              has_weekly_and_monthly: true,
              supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
              currency_code: data.currency,
            };
            break;
          }
        }
      } catch (error) {
        console.error(`[Symbols] Finnhub error for ${variant}:`, error);
      }
    }
  }

  // 2️⃣ Fallback to Yahoo Finance
  if (!symbolInfo) {
    console.log(`[Symbols] Trying Yahoo for ${ticker}`);
    try {
      const yahooTicker = cleanYahooSymbol(ticker);
      const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(yahooTicker)}?modules=price,summaryProfile,quoteType`;
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      
      const res = await fetch(url, { 
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      
      if (res.ok) {
        const data = await res.json();
        const result = data.quoteSummary?.result?.[0];
        
        if (result && result.price) {
          console.log(`[Symbols] ✓ Yahoo resolved: ${yahooTicker}`);
          
          const price = result.price;
          const isCrypto = price.quoteType === 'CRYPTOCURRENCY';
          const resolvedExchange = price.exchangeName || exchange || 'NASDAQ';
          const session = isCrypto ? '24x7' : (exchangeSessions[resolvedExchange] || exchangeSessions['DEFAULT']);
          const priceValue = price.regularMarketPrice?.raw;

          symbolInfo = {
            name: price.longName || price.shortName || symbol,
            ticker: symbol,
            description: price.longName || symbol,
            exchange: resolvedExchange,
            type: isCrypto ? 'crypto' : 'stock',
            session: session,
            timezone: 'Etc/UTC',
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
    } catch (error) {
      console.error(`[Symbols] Yahoo error for ${ticker}:`, error);
    }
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

  symbolCache.set(symbol, { data: symbolInfo, timestamp: Date.now() });
  console.log(`[Symbols] ✓ Cached: ${symbol}`);
  
  return NextResponse.json(symbolInfo);
}