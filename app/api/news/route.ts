import { NextRequest, NextResponse } from 'next/server';
import { getMarketStories } from '../../../lib/news/service.ts';
import { getAllSourcesHealth } from '../../../lib/news/source-health.ts';
import { decodeHtmlEntities } from '../../../lib/news/html-decode.ts';
import { isValidTickerSymbol } from '../../../lib/news/entity-resolver.ts';

const TAB_DEFINITIONS: Record<
  string,
  { categories: string[]; keywords?: string[] }
> = {
  policy: {
    categories: ['MONETARY_POLICY', 'REGULATORY', 'REGULATORY_LEGAL', 'GEOPOLITICS_TRADE', 'POLICY'],
    keywords: ['fed', 'federal reserve', 'powell', 'fomc', 'sec', 'central bank', 'rate cut', 'rate hike', 'treasury', 'tariff', 'sanction', 'white house', 'biden', 'trump', 'congress', 'ecb'],
  },
  macro: {
    categories: ['MACRO_ECONOMY', 'MACRO_DATA', 'MACRO', 'ECONOMIC'],
    keywords: ['inflation', 'cpi', 'gdp', 'jobs', 'unemployment', 'recession', 'economy', 'yield', 'bonds', 'dollar', 'dxy'],
  },
  earnings: {
    categories: ['EARNINGS', 'CORPORATE_ACTION', 'MARKET_ACTION', 'BUSINESS', 'COMPANY'],
    keywords: ['earnings', 'revenue', 'profit', 'quarterly', 'guidance', 'q1', 'q2', 'q3', 'q4', 'acquisition', 'merger', 'dividend', 'ceo', 'shares', 'stock', 'investors'],
  },
  commodities: {
    categories: ['ENERGY_COMMODITIES', 'COMMODITIES', 'ENERGY', 'OIL'],
    keywords: ['oil', 'crude', 'brent', 'wti', 'gas', 'gold', 'silver', 'copper', 'opec', 'energy', 'metals'],
  },
  crypto: {
    categories: ['CRYPTO_MARKETS', 'CRYPTO', 'BLOCKCHAIN', 'WEB3'],
    keywords: ['bitcoin', 'btc', 'crypto', 'ethereum', 'eth', 'solana', 'binance', 'coinbase', 'token', 'blockchain', 'etf'],
  },
};

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const category = searchParams.get('category') || undefined;
    const tab = searchParams.get('tab') || undefined;
    const symbol = searchParams.get('symbol') || undefined;
    const importance = searchParams.get('importance') || undefined;
    const search = searchParams.get('search') || undefined;
    const forceRefresh = searchParams.get('refresh') === 'true';
    const MAX_OFFSET = 10_000;
    const rawOffset = parseInt(searchParams.get('offset') || '0', 10);
    const offset = Number.isFinite(rawOffset)
      ? Math.min(Math.max(0, rawOffset), MAX_OFFSET)
      : 0;

    const rawLimit = parseInt(searchParams.get('limit') || '50', 10);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(1, rawLimit), 100)
      : 50;

    console.log(
      `[API /api/news] Fetching: category=${category || 'all'} tab=${tab || 'none'} offset=${offset} limit=${limit} refresh=${forceRefresh}`
    );

    // If explicit category is provided, pass it to service; otherwise retrieve all and filter
    const rawStories = await getMarketStories({
      category: category && category !== 'all' ? category : undefined,
      symbol,
      importance,
      search,
      forceRefresh,
    });

    let filteredStories = rawStories;

    // Filter by tab if specified
    if (tab && tab !== 'all' && TAB_DEFINITIONS[tab]) {
      const def = TAB_DEFINITIONS[tab];
      filteredStories = rawStories.filter((s) => {
        const cat = (s.category || '').toUpperCase();
        if (def.categories.some((c) => cat.includes(c))) return true;
        const full = `${s.headline} ${s.summary} ${s.primaryAuthority}`.toLowerCase();
        return Boolean(def.keywords?.some((k) => full.includes(k)));
      });
    }

    // Sanitize stories so both modern stories and legacy articles are guaranteed free of numeric amounts / dollar figures
    const sanitizedStories = filteredStories.map((s) => {
      const cleanTickers = (s.tickers || []).filter(isValidTickerSymbol).slice(0, 8);
      return {
        ...s,
        tickers: cleanTickers,
      };
    });

    // Provide both modern 'stories' and legacy 'articles' for seamless backward compatibility
    const allArticles = sanitizedStories.map((s) => ({
      id: s.id,
      headline: decodeHtmlEntities(s.headline),
      summary: decodeHtmlEntities(s.summary),
      source: s.primaryAuthority,
      url: s.sources[0]?.url || '#',
      datetime: Math.floor(s.lastUpdatedAt / 1000),
      category: s.category.toLowerCase(),
      related: s.tickers.join(',') || symbol || '',
      tickers: s.tickers,
      macroAssets: s.macroAssets,
      importance: s.importance,
      direction: s.direction,
      sourceCount: s.sourceCount,
      sources: s.sources,
      isAiEnriched: s.isAiEnriched,
      impactSummary: s.impactSummary,
      tradingImplication: s.tradingImplication,
      confidence: s.confidence,
    }));

    const paginatedArticles = allArticles.slice(offset, offset + limit);
    const paginatedStories = sanitizedStories.slice(offset, offset + limit);
    const sourcesHealth = getAllSourcesHealth();

    console.log(
      `[API /api/news] Returned ${paginatedArticles.length} articles (total available: ${allArticles.length}) for tab=${tab || 'all'}`
    );

    return NextResponse.json(
      {
        stories: paginatedStories,
        articles: paginatedArticles,
        total: allArticles.length,
        offset,
        limit,
        hasMore: offset + paginatedArticles.length < allArticles.length,
        sourcesHealth,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=180',
        },
      }
    );
  } catch (error) {
    console.error('[API News Error]:', error);
    return NextResponse.json(
      { error: 'Failed to fetch news stories', stories: [], articles: [], total: 0, hasMore: false },
      { status: 500 }
    );
  }
}
