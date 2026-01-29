import { NextResponse } from 'next/server';

// In-memory cache for resolved symbol information
const symbolCache = new Map();

/**
 * Guesses the price scale (number of decimal places) for a symbol.
 * @param price The current price of the symbol.
 * @param symbol The symbol ticker.
 * @returns A pricescale value (e.g., 100 for 2 decimal places).
 */
function guessPriceScale(price: number, symbol: string): number {
    // Crypto symbols often have high precision
    if (symbol.toUpperCase().includes('USD')) { // A simple heuristic for crypto
        if (price < 1) return 1000000; // e.g., 0.001234
        if (price < 10) return 10000;  // e.g., 1.2345
    }
    // For most stocks, 2 decimal places is standard
    return 100;
}

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const symbol = searchParams.get('symbol') || '';

    if (!symbol) {
        return NextResponse.json({ s: 'error', errmsg: 'no symbol provided' }, { status: 400 });
    }

    // --- Caching Layer ---
    if (symbolCache.has(symbol)) {
        console.log(`[TradingView API] ✓ Symbol Cache HIT for: ${symbol}`);
        return NextResponse.json(symbolCache.get(symbol));
    }
    console.log(`[TradingView API] ✗ Symbol Cache MISS for: ${symbol}`);
    // ---------------------

    const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
    let symbolInfo = null;

    // 1️⃣ Try to resolve symbol with Finnhub
    if (FINNHUB_KEY) {
        try {
            console.log(`[TradingView API] Resolving symbol with Finnhub: ${symbol}`);
            const url = `https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${FINNHUB_KEY}`;
            const res = await fetch(url);
            if (!res.ok) throw new Error('Finnhub profile request failed');
            const data = await res.json();

            if (data && data.ticker) {
                symbolInfo = {
                    name: data.name || symbol,
                    ticker: data.ticker || symbol,
                    description: data.name || symbol,
                    exchange: data.exchange,
                    logo: data.logo,
                    type: data.finnhubIndustry === 'Crypto' ? 'crypto' : 'stock',
                    session: '24x7', // Generic session, can be refined
                    timezone: 'Etc/UTC',
                    minmov: 1,
                    pricescale: guessPriceScale(data.ipo, symbol),
                    has_intraday: true,
                    has_daily: true,
                    has_weekly_and_monthly: true,
                    supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
                    currency_code: data.currency,
                };
            }
        } catch (error) {
            console.log(`[TradingView API] ✗ Finnhub symbol resolve failed: ${error}, falling back...`);
        }
    }

    // 2️⃣ Fallback to Yahoo Finance if Finnhub fails
    if (!symbolInfo) {
        try {
            console.log(`[TradingView API] Resolving symbol with Yahoo: ${symbol}`);
            const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?modules=price,summaryProfile,quoteType`;
            const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
            if (!res.ok) throw new Error('Yahoo quote summary request failed');
            const data = await res.json();
            const result = data.quoteSummary?.result?.[0];

            if (result && result.price) {
                const price = result.price;
                symbolInfo = {
                    name: price.longName || price.shortName || symbol,
                    ticker: price.symbol || symbol,
                    description: price.longName || symbol,
                    exchange: price.exchangeName,
                    type: price.quoteType.toLowerCase() || 'stock',
                    session: '24x7',
                    timezone: 'Etc/UTC',
                    minmov: 1,
                    pricescale: guessPriceScale(price.regularMarketPrice?.raw, symbol),
                    has_intraday: true,
                    has_daily: true,
                    has_weekly_and_monthly: true,
                    supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
                    currency_code: price.currency,
                };
            }
        } catch (error) {
            console.log(`[TradingView API] ✗ Yahoo symbol resolve failed: ${error}`);
        }
    }

    // 3️⃣ If all lookups fail, use the original minimal info
    if (!symbolInfo) {
        console.log(`[TradingView API] ✗ All resolvers failed for ${symbol}, returning default info.`);
        symbolInfo = {
            name: symbol,
            ticker: symbol,
            description: symbol,
            type: 'stock',
            session: '24x7',
            timezone: 'Etc/UTC',
            minmov: 1,
            pricescale: 100,
            has_intraday: true,
            supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M']
        };
    }

    // Cache the result for 1 hour
    symbolCache.set(symbol, symbolInfo);
    setTimeout(() => {
        console.log(`[TradingView API] 🗑️ Expiring symbol cache for: ${symbol}`);
        symbolCache.delete(symbol);
    }, 60 * 60 * 1000);

    return NextResponse.json(symbolInfo);
}
