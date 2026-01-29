import { NextResponse } from 'next/server';

// A simple in-memory cache for search results.
const cache = new Map();

// Your original search function, with caching and fallback added.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('query') || '';
  const limit = parseInt(searchParams.get('limit') || '30', 10);

  if (!query) return NextResponse.json([]);

  // --- Caching Layer ---
  const cacheKey = query.toUpperCase();
  if (cache.has(cacheKey)) {
    console.log(`[TradingView API] ✓ Search Cache HIT for: ${cacheKey}`);
    return NextResponse.json(cache.get(cacheKey).slice(0, limit));
  }
  console.log(`[TradingView API] ✗ Search Cache MISS for: ${cacheKey}`);
  // ---------------------

  const FINNHUB = process.env.FINNHUB_API_KEY ?? '';
  let results: any[] = [];

  // 1️⃣ Try Finnhub first (your original logic)
  if (FINNHUB) {
    try {
      console.log(`[TradingView API] Searching Finnhub for: ${query}`);
      const url = `https://finnhub.io/api/v1/search?q=${encodeURIComponent(query)}&token=${FINNHUB}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Finnhub request failed');
      const data = await res.json();
      results = (data.result || []).map((r: any) => ({
        symbol: r.symbol,
        full_name: r.symbol,
        description: r.description || r.symbol,
        exchange: r.exchange || '',
        type: r.type || 'stock',
      }));
    } catch (e) {
      console.log(`[TradingView API] ✗ Finnhub search failed: ${e}, falling back...`);
      // Proceed to fallback
    }
  }

  // 2️⃣ Fallback to Yahoo Finance if Finnhub fails or returns no results
  if (results.length === 0) {
    try {
      console.log(`[TradingView API] Searching Yahoo for: ${query}`);
      const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&lang=en-US&region=US&quotesCount=20&newsCount=0`;
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!res.ok) throw new Error('Yahoo request failed');
      const data = await res.json();
      results = (data.quotes || []).map((q: any) => ({
        symbol: q.symbol,
        full_name: q.longname || q.shortname || q.symbol,
        description: q.longname || q.shortname || q.symbol,
        exchange: q.exchDisp || q.exchange || '',
        type: q.quoteType?.toLowerCase() || 'stock',
      }));
    } catch (e) {
        console.log(`[TradingView API] ✗ Yahoo search failed: ${e}`);
    }
  }

  // --- Set Cache ---
  if (results.length > 0) {
      console.log(`[TradingView API] ✓ Search success, caching ${results.length} results for: ${cacheKey}`);
      cache.set(cacheKey, results);
      // Set a timeout to clear the cache for this query after 5 minutes
      setTimeout(() => {
        console.log(`[TradingView API] 🗑️ Expiring search cache for: ${cacheKey}`);
        cache.delete(cacheKey);
      }, 5 * 60 * 1000); // 5 minutes
  }
  // -----------------

  return NextResponse.json(results.slice(0, limit));
}
