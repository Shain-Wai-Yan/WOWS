
import { NextResponse } from 'next/server';

/**
 * =================================================================================
 * Production-Ready Search Resolver for TradingView (V2 - International)
 * =================================================================================
 * This API route provides symbol search results for the TradingView charting library.
 * It has been upgraded to provide comprehensive international results and operate
 * reliably in a serverless environment.
 *
 * Key Improvements:
 * 1.  **Global Search Unlocked:** The Yahoo Finance fallback is no longer restricted
 *     to the `US` region, allowing it to find symbols from exchanges worldwide.
 * 2.  **Serverless-Safe Caching:** Replaced the unreliable `setTimeout` with a robust
 *     Time-to-Live (TTL) timestamp mechanism, which is essential for production
 *     serverless environments (e.g., Vercel).
 * 3.  **Intelligent API Waterfall:** It continues to use the Finnhub -> Yahoo Finance
 *     waterfall to maximize result coverage.
 * 4.  **Standardized Symbol Formatting:** Search results are now formatted with the
 *     correct `EXCHANGE:SYMBOL` convention that the TradingView library expects,
 *     ensuring that selected symbols can be resolved by the `symbols` endpoint.
 * 5.  **Deduplication:** Combines and deduplicates results from all sources for a
 *     clean, comprehensive response.
 * =================================================================================
 */

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes in milliseconds
const searchCache = new Map<string, { data: any[]; timestamp: number }>();

// Maps Yahoo/Finnhub exchange codes to the display name TradingView prefers.
// prettier-ignore
const exchangeMappings: { [key: string]: string } = {
    'NAS': 'NASDAQ', 'NYS': 'NYSE', 'PCX': 'NYSE ARCA', 'AMS': 'EURONEXT',
    'PAR': 'EURONEXT', 'BRU': 'EURONEXT', 'LIS': 'EURONEXT', 'DUB': 'EURONEXT',
    'TSE': 'TSE', 'SHS': 'SSE', 'HKS': 'HKEX', 'LSE': 'LSE', 'SAO': 'Bovespa',
    'MEX': 'BMV', 'TAI': 'TWSE', 'FRA': 'FWB', 'GER': 'XETRA',
};


export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('query') || '';
    const limit = parseInt(searchParams.get('limit') || '30', 10);

    if (!query) {
        return NextResponse.json([]);
    }

    const cacheKey = query.toUpperCase();
    const cachedEntry = searchCache.get(cacheKey);
    if (cachedEntry && Date.now() - cachedEntry.timestamp < CACHE_TTL) {
        console.log(`[TradingView API] ✓ Search Cache HIT for: ${cacheKey}`);
        return NextResponse.json(cachedEntry.data.slice(0, limit));
    }
    console.log(`[TradingView API] ✗ Search Cache MISS for: ${cacheKey}`);

    let allResults: any[] = [];

    // --- API Waterfall ---

    // 1️⃣ Finnhub Search
    const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
    if (FINNHUB_KEY) {
        try {
            const url = `https://finnhub.io/api/v1/search?q=${encodeURIComponent(query)}&token=${FINNHUB_KEY}`;
            const res = await fetch(url);
            if (!res.ok) throw new Error('Finnhub search request failed');
            const data = await res.json();
            const finnhubResults = (data.result || []).map((r: any) => {
                const exchange = r.exchange || '';
                const displayExchange = exchangeMappings[exchange] || exchange;
                return {
                    symbol: `${displayExchange}:${r.symbol}`,
                    full_name: `${displayExchange}:${r.symbol}`,
                    description: r.description || r.symbol,
                    exchange: displayExchange,
                    type: r.type?.toLowerCase() || 'stock',
                };
            });
            allResults.push(...finnhubResults);
        } catch (e) {
            console.error("[TradingView API] ✗ Finnhub search failed:", e);
        }
    }

    // 2️⃣ Yahoo Finance Global Search (No Region Lock)
    try {
        // FIX: Removed `region=US` to enable global search
        const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&lang=en-US&quotesCount=20&newsCount=0`;
        const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!res.ok) throw new Error('Yahoo search request failed');
        const data = await res.json();
        const yahooResults = (data.quotes || []).map((q: any) => {
            const exchange = q.exchDisp || q.exchange || '';
            const displayExchange = exchangeMappings[exchange] || exchange;
            return {
                symbol: `${displayExchange}:${q.symbol}`,
                full_name: q.longname || q.shortname || q.symbol,
                description: q.longname || q.shortname || q.symbol,
                exchange: displayExchange,
                type: q.quoteType?.toLowerCase() || 'stock',
            };
        });
        allResults.push(...yahooResults);
    } catch (e) {
        console.error("[TradingView API] ✗ Yahoo search failed:", e);
    }
    
    // --- Deduplication and Caching ---

    // Use a Map to deduplicate based on the unique symbol identifier
    const uniqueResults = Array.from(new Map(allResults.map(item => [item.symbol, item])).values());
    
    if (uniqueResults.length > 0) {
        console.log(`[TradingView API] ✓ Search success, caching ${uniqueResults.length} results for: ${cacheKey}`);
        searchCache.set(cacheKey, { data: uniqueResults, timestamp: Date.now() });
    }

    return NextResponse.json(uniqueResults.slice(0, limit));
}
