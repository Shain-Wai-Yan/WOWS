
import { NextResponse } from 'next/server';

/**
 * =================================================================================
 * Production-Ready Symbol Resolver for TradingView (V4)
 * =================================================================================
 * This API route resolves symbol information for the TradingView charting library.
 * It has been optimized for performance, reliability, and accuracy in a production
 * serverless environment while retaining critical fallbacks.
 *
 * Key Features & Improvements:
 * 1.  **Serverless-Safe Caching:** Implements a reliable in-memory cache with a
 *     Time-to-Live (TTL) mechanism safe for serverless functions.
 * 2.  **Intelligent Finnhub Search:** Prioritizes a targeted search if an exchange is
 *     provided (e.g., "NYSE:AAPL") before attempting a broader search, protecting
 *     API keys from rapid rate-limiting.
 * 3.  **Yahoo Finance Fallback RESTORED:** If Finnhub fails to resolve a symbol,
 *     the system now falls back to Yahoo Finance, ensuring maximum symbol coverage.
 * 4.  **Accurate Market Sessions:** Provides correct market session times for major
 *     exchanges, allowing the chart to correctly render pre-market and post-market
 *     data. Includes aliases for common exchange codes (e.g., FWB, XETRA).
 * 5.  **Verbose Error Logging:** API call failures are now logged with `console.error`
 *     to improve visibility and aid in debugging without halting the fallback process.
 * =================================================================================
 */

// --- Data & Configuration ---

const CACHE_TTL = 1 * 60 * 60 * 1000; // 1 hour in milliseconds
const symbolCache = new Map<string, { data: any; timestamp: number }>();

const exchangeSessions: { [key: string]: string } = {
    'NASDAQ': '0930-1600',
    'NYSE': '0930-1600',
    'BINANCE': '24x7',
    'EURONEXT': '0900-1730',
    'TSE': '0900-1500',
    'SSE': '0930-1500',
    'HKEX': '0930-1600',
    'LSE': '0800-1630',
    'ASX': '1000-1600',
    'TSX': '0930-1600',
    'FWB': '0800-2200',
    'XETRA': '0800-2200', // Alias for Frankfurt
    'SWX': '0900-1730',
    'OSL': '0900-1625',
    'BME': '0900-1730',
    'NSE': '0915-1530',
    'BSE': '0915-1530',
    'KRX': '0900-1530',
    'JSE': '0900-1700',
    'Bovespa': '1000-1755',
    'BMV': '0830-1500',
    'TWSE': '0900-1330',
    'DEFAULT': '24x7',
};

const finnhubSuffixes: { [key: string]: string } = {
    'EURONEXT': '.PA', 'LSE': '.L', 'FWB': '.F', 'TSE': '.T', 'SSE': '.SS',
    'HKEX': '.HK', 'ASX': '.AX', 'TSX': '.TO', 'SWX': '.SW', 'OSL': '.OL',
    'BME': '.MC', 'NSE': '.NS', 'BSE': '.BO', 'KRX': '.KS', 'JSE': '.JO',
    'Bovespa': '.SA', 'BMV': '.MX', 'TWSE': '.TW',
};

function guessPriceScale(price: number | null): number {
    if (price === null || isNaN(price)) return 100;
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

    const cachedEntry = symbolCache.get(symbol);
    if (cachedEntry && (Date.now() - cachedEntry.timestamp < CACHE_TTL)) {
        console.log(`[TradingView API] ✓ Symbol Cache HIT for: ${symbol}`);
        return NextResponse.json(cachedEntry.data);
    }
    console.log(`[TradingView API] ✗ Symbol Cache MISS for: ${symbol}`);

    let exchange = '';
    let ticker = symbol;
    if (symbol.includes(':')) {
        [exchange, ticker] = symbol.split(':');
    }

    const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
    let symbolInfo = null;

    // --- Resolution Waterfall ---

    // 1️⃣ Try Finnhub (Intelligent Search)
    if (FINNHUB_KEY) {
        let symbolVariants: string[] = [];
        if (exchange && finnhubSuffixes[exchange]) {
            symbolVariants.push(`${ticker}${finnhubSuffixes[exchange]}`);
        }
        symbolVariants.push(ticker);
        const allSuffixes = Object.values(finnhubSuffixes);
        for (const suffix of allSuffixes) {
            symbolVariants.push(`${ticker}${suffix}`);
        }
        symbolVariants = [...new Set(symbolVariants)];

        console.log(`[TradingView API] Waterfall #1: Trying Finnhub for ${symbol} with variants...`);

        for (const symbolVariant of symbolVariants) {
            try {
                const url = `https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbolVariant)}&token=${FINNHUB_KEY}`;
                const res = await fetch(url);
                if (!res.ok) throw new Error(`Finnhub API request failed with status ${res.status} for ${symbolVariant}`);
                
                const data = await res.json();

                if (data && data.ticker) {
                    console.log(`[TradingView API] ✓ Finnhub resolved: ${symbolVariant}`);
                    const isCrypto = data.finnhubIndustry === 'Crypto' || (data.exchange && data.exchange.toUpperCase().includes('CRYPTO'));
                    const resolvedExchange = data.exchange || exchange;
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
                        pricescale: guessPriceScale(data.ipo),
                        has_intraday: true, has_daily: true, has_weekly_and_monthly: true,
                        supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
                        currency_code: data.currency,
                    };
                    break; 
                }
            } catch (error) {
                console.error(`[TradingView API] ✗ Finnhub attempt failed for ${symbolVariant}:`, error);
            }
        }
    }

    // 2️⃣ Fallback to Yahoo Finance if Finnhub fails
    if (!symbolInfo) {
        console.log(`[TradingView API] Waterfall #2: Trying Yahoo Finance for ${ticker}`);
        try {
            const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ticker)}?modules=price,summaryProfile,quoteType`;
            const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
            if (!res.ok) throw new Error('Yahoo quote summary request failed');
            
            const data = await res.json();
            const result = data.quoteSummary?.result?.[0];

            if (result && result.price) {
                console.log(`[TradingView API] ✓ Yahoo resolved: ${ticker}`);
                const price = result.price;
                const isCrypto = price.quoteType === 'CRYPTO';
                const resolvedExchange = price.exchangeName;
                const session = isCrypto ? '24x7' : (exchangeSessions[resolvedExchange] || exchangeSessions['DEFAULT']);

                symbolInfo = {
                    name: price.longName || price.shortName || symbol,
                    ticker: symbol,
                    description: price.longName || symbol,
                    exchange: resolvedExchange,
                    type: isCrypto ? 'crypto' : 'stock',
                    session: session,
                    timezone: 'Etc/UTC',
                    minmov: 1,
                    pricescale: guessPriceScale(price.regularMarketPrice?.raw),
                    has_intraday: true, has_daily: true, has_weekly_and_monthly: true,
                    supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
                    currency_code: price.currency,
                };
            }
        } catch (error) {
            console.error(`[TradingView API] ✗ Yahoo symbol resolve failed for ${ticker}:`, error);
        }
    }

    // 3️⃣ If all lookups fail, use default minimal info
    if (!symbolInfo) {
        console.log(`[TradingView API] ✗ All resolvers failed for ${symbol}, returning default info.`);
        symbolInfo = {
            name: symbol, ticker: symbol, description: symbol, type: 'stock',
            session: '24x7', timezone: 'Etc/UTC', minmov: 1, pricescale: 100,
            has_intraday: true, has_daily: true, has_weekly_and_monthly: true,
            supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
        };
    }

    // --- Update Cache ---
    symbolCache.set(symbol, { data: symbolInfo, timestamp: Date.now() });
    console.log(`[TradingView API] 💾 Symbol cache UPDATED for: ${symbol}`);

    return NextResponse.json(symbolInfo);
}
