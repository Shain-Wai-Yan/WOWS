import { NextResponse } from 'next/server';
import { TtlCache } from '@/lib/route-cache';
import { searchCryptoCatalog } from '@/lib/market-engine/crypto-catalog';
import { chartInstrumentLogoUrl } from '@/lib/symbol-logo';

const CACHE_TTL = 5 * 60 * 1000;
const SEARCH_TIMEOUT = 6000;
// Bounded: every distinct query typed would otherwise persist for the life of
// the server instance, and search terms are unbounded user input.
const searchCache = new TtlCache<SearchResult[]>(300, CACHE_TTL);
// Symbol listings barely move. Without this every keystroke was a full round
// trip even when the server already had the answer.
const SEARCH_CACHE_CONTROL = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';

const supportedExchanges = new Set([
  'NASDAQ', 'NYSE', 'ARCA', 'AMEX', 'BATS', 'OTC', 'OTCQX', 'OTCQB', 'PINK',
  'EURONEXT', 'XETRA', 'FWB', 'LSE', 'VIE', 'TSE', 'TSX', 'TSXV',
  'BOVESPA', 'BMV', 'SGX', 'SSE', 'SZSE', 'HKEX', 'IDX', 'KRX', 'TWSE',
  'TASE', 'STO', 'OSL', 'NSE', 'BSE', 'ATHEN', 'BURSA', 'SET', 'SIX',
  'CPH', 'HEL', 'ICE', 'ASX', 'JSE', 'BINANCE', 'OKX', 'COINBASE',
]);

const exchangeMappings: { [key: string]: string } = {
  'NAS': 'NASDAQ', 'NYS': 'NYSE', 'PCX': 'ARCA', 'AMS': 'EURONEXT',
  'PAR': 'EURONEXT', 'BRU': 'EURONEXT', 'LIS': 'EURONEXT', 'DUB': 'EURONEXT',
  'TSE': 'TSE', 'SHS': 'SSE', 'HKS': 'HKEX', 'LSE': 'LSE', 'SAO': 'BOVESPA',
  'MEX': 'BMV', 'TAI': 'TWSE', 'FRA': 'FWB', 'GER': 'XETRA', 'SGX': 'SGX',
  'HKG': 'HKEX', 'SHH': 'SSE', 'SHZ': 'SZSE', 'BOM': 'BSE', 'NSE': 'NSE',
  'TYO': 'TSE', 'KRX': 'KRX', 'TWO': 'TWSE', 'IDX': 'IDX', 'BKK': 'SET',
  'AUS': 'ASX', 'JOH': 'JSE', 'TLV': 'TASE', 'ATH': 'ATHEN', 'VIE': 'VIE',
};

const cryptoPatterns = /^(BTC|ETH|ADA|SOL|XRP|DOGE|SHIB|MATIC|LINK|AVAX|DOT|ATOM|NEAR|FTX|CRO|LUNA|USDT|USDC|BUSD|DAI|WETH)/i;
const cryptoExchanges = /BINANCE|OKX|COINBASE|CRYPTO|DERIBIT|BYBIT/i;

interface SearchResult {
  symbol: string;
  full_name: string;
  description: string;
  exchange: string;
  type: string;
  score?: number;
  logo_urls?: [string];
}

function normalizeExchange(exchange: string): string {
  const upper = exchange?.toUpperCase() || '';
  const mapped = exchangeMappings[upper] || upper || 'NASDAQ';
  
  if (supportedExchanges.has(mapped)) {
    return mapped;
  }
  
  return 'NASDAQ';
}

function isExchangeSupported(exchange: string): boolean {
  return supportedExchanges.has(exchange);
}

function detectAssetType(symbol: string, exchange: string, quoteType?: string): string {
  if (quoteType === 'CRYPTOCURRENCY') return 'crypto';
  if (quoteType === 'EQUITY' || quoteType === 'STOCK' || quoteType === 'Common Stock') return 'stock';
  if (quoteType === 'FUTURE' || quoteType === 'INDEX') return 'futures';
  if (quoteType === 'ETF') return 'fund';
  if (quoteType === 'OPTION') return 'option';
  if (cryptoPatterns.test(symbol) || cryptoExchanges.test(exchange)) return 'crypto';
  return 'stock';
}

function scoreResult(result: SearchResult, query: string): number {
  let score = 0;
  const lowerQuery = query.toLowerCase();
  const symbolPart = result.symbol.split(':')[1]?.toLowerCase() || result.symbol.toLowerCase();
  const lowerDesc = result.description.toLowerCase();

  if (symbolPart === lowerQuery) score += 2000;
  else if (symbolPart.startsWith(lowerQuery)) score += 800;
  else if (symbolPart.includes(lowerQuery)) score += 300;

  if (lowerDesc.toLowerCase().startsWith(lowerQuery)) score += 500;
  else if (lowerDesc.includes(lowerQuery)) score += 150;

  if (result.type === 'stock') {
    score += 100;
    const stockWeight: Record<string, number> = {
      'NASDAQ': 200, 'NYSE': 150, 'HKEX': 80, 'LSE': 80, 'EURONEXT': 70, 'TSE': 70, 'SSE': 60, 'BSE': 60, 'XETRA': 50,
    };
    score += stockWeight[result.exchange] || 20;
  } else if (result.type === 'crypto') {
    score += 150;
    const cryptoWeight: Record<string, number> = {
      'OKX': 350, 'BINANCE': 350, 'COINBASE': 300,
    };
    score += cryptoWeight[result.exchange] || 10;
  } else if (result.type === 'fund') {
    score += 50;
    score += 50;
  } else {
    score += 20;
  }

  return score;
}

function deduplicateAndRank(results: SearchResult[], query: string): SearchResult[] {
  const seen = new Map<string, SearchResult>();

  for (const result of results) {
    const symbol = result.symbol.split(':')[1] || result.symbol;
    const key = `${symbol.toUpperCase()}:${result.exchange}`;

    if (!seen.has(key)) {
      result.score = scoreResult(result, query);
      seen.set(key, result);
    } else {
      const existing = seen.get(key)!;
      const newScore = scoreResult(result, query);

      if (newScore > (existing.score || 0)) {
        result.score = newScore;
        seen.set(key, result);
      }
    }
  }

  return Array.from(seen.values())
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .map((result) => {
      const cleaned = { ...result };
      delete cleaned.score;
      cleaned.logo_urls = [chartInstrumentLogoUrl(cleaned.symbol, cleaned.type)];
      return cleaned;
    });
}

async function fetchFinnhubResults(query: string, finnhubKey: string): Promise<SearchResult[]> {
  try {
    const url = `https://finnhub.io/api/v1/search?q=${encodeURIComponent(query)}`;
    const res = await fetch(url, { headers: { 'X-Finnhub-Token': finnhubKey }, signal: AbortSignal.timeout(SEARCH_TIMEOUT) });

    if (!res.ok) throw new Error(`Finnhub HTTP ${res.status}`);

    const data = await res.json();
    const results: SearchResult[] = [];

    for (const r of data.result || []) {
      const exchange = normalizeExchange(r.exchange);
      
      if (!isExchangeSupported(exchange)) {
        continue;
      }

      const type = detectAssetType(r.symbol, exchange, r.type);

      results.push({
        symbol: `${exchange}:${r.symbol}`,
        full_name: `${exchange}:${r.symbol}`,
        description: r.description || r.symbol,
        exchange: exchange,
        type: type,
      });
    }

    console.log(`[Search] Finnhub: ${results.length}/${data.result?.length || 0} results (filtered)`);
    return results;
  } catch (error) {
    console.error(`[Search] Finnhub failed:`, error);
    return [];
  }
}

async function fetchYahooResults(query: string): Promise<SearchResult[]> {
  try {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&lang=en-US&quotesCount=40&newsCount=0&enableFuzzyQuery=false`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(SEARCH_TIMEOUT),
    });

    if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`);

    const data = await res.json();
    const results: SearchResult[] = [];

    for (const q of data.quotes || []) {
      const exchange = normalizeExchange(q.exchDisp || q.exchange);

      if (!isExchangeSupported(exchange)) {
        continue;
      }

      const type = detectAssetType(q.symbol, exchange, q.quoteType);

      results.push({
        symbol: `${exchange}:${q.symbol}`,
        full_name: q.longname || q.shortname || q.symbol,
        description: q.longname || q.shortname || q.symbol,
        exchange: exchange,
        type: type,
      });
    }

    console.log(`[Search] Yahoo: ${results.length}/${data.quotes?.length || 0} results (filtered)`);
    return results;
  } catch (error) {
    console.error(`[Search] Yahoo failed:`, error);
    return [];
  }
}

async function fetchCryptoResults(query: string, exchangeFilter?: string): Promise<SearchResult[]> {
  try {
    const cryptoMatches = await searchCryptoCatalog(query, {
      exchange: exchangeFilter,
      limit: 60,
    });
    return cryptoMatches.map((c) => ({
      symbol: `${c.exchange}:${c.symbol}`,
      full_name: `${c.exchange}:${c.symbol}`,
      description: `${c.name} (${c.baseAsset}/${c.quoteAsset})`,
      exchange: c.exchange,
      type: 'crypto',
    }));
  } catch (error) {
    console.error('[Search] Crypto catalog failed:', error);
    return [];
  }
}

export async function GET(request: Request): Promise<NextResponse<SearchResult[]>> {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get('query') || '').trim();
  const limit = Math.min(parseInt(searchParams.get('limit') || '30', 10), 100);

  // The charting library passes these when the user narrows the search dialog.
  // Applied after the cache read so the cache stays keyed on `query` alone.
  const exchangeFilter = (searchParams.get('exchange') || '').trim().toUpperCase();
  const typeFilter = (searchParams.get('type') || '').trim().toLowerCase();
  const applyFilters = (rows: SearchResult[]): SearchResult[] =>
    (!exchangeFilter && !typeFilter)
      ? rows
      : rows.filter((r) =>
          (!exchangeFilter || r.exchange.toUpperCase() === exchangeFilter) &&
          (!typeFilter || r.type.toLowerCase() === typeFilter));

  if (!query || query.length < 1) {
    return NextResponse.json([]);
  }

  const cacheKey = query.toUpperCase();
  const cached = searchCache.get(cacheKey);

  if (cached) {
    console.log(`[Search] 💾 CACHE HIT: "${query}"`);
    const filtered = applyFilters(cached);
    return NextResponse.json(filtered.slice(0, limit), {
      headers: {
        'Cache-Control': SEARCH_CACHE_CONTROL,
        'X-Cache': 'HIT',
        'X-Total': filtered.length.toString(),
      },
    });
  }

  console.log(`[Search] 🔍 CACHE MISS: "${query}"`);

  const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
  let allResults: SearchResult[] = [];

  const promises: Promise<SearchResult[]>[] = [
    fetchCryptoResults(query, exchangeFilter),
    fetchYahooResults(query),
  ];

  if (FINNHUB_KEY) {
    promises.push(fetchFinnhubResults(query, FINNHUB_KEY));
  }

  const resultArrays = await Promise.all(promises);
  allResults = resultArrays.flat();
  console.log(`[Search] Combined across crypto, Yahoo, Finnhub: ${allResults.length} total raw candidates`);

  const dedupedResults = deduplicateAndRank(allResults, query);

  if (dedupedResults.length > 0) {
    console.log(`[Search] ✅ Final: ${dedupedResults.length} unique, ranked results`);
    searchCache.set(cacheKey, dedupedResults);
  } else {
    console.log(`[Search] ⚠️ No results found for: "${query}"`);
  }

  const filteredResults = applyFilters(dedupedResults);

  return NextResponse.json(filteredResults.slice(0, limit), {
    headers: {
      'Cache-Control': SEARCH_CACHE_CONTROL,
      'X-Cache': 'MISS',
      'X-Results': filteredResults.length.toString(),
      'X-Limit': limit.toString(),
    },
  });
}
