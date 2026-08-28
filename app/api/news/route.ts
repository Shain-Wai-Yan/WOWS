/* eslint-disable @typescript-eslint/no-explicit-any -- normalizes untyped Finnhub news JSON */
import { NextRequest, NextResponse } from 'next/server';
import { parseSymbol } from '@/lib/alerts/engine';

const FINNHUB_BASE_URL = 'https://finnhub.io/api/v1';
const NEWS_CATEGORIES = new Set(['general', 'forex', 'crypto', 'merger']);

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const requestedCategory = searchParams.get('category') || 'general';
    const category = requestedCategory.trim().toLowerCase();
    const rawSymbol = searchParams.get('symbol');
    const parsedSymbol = rawSymbol ? parseSymbol(rawSymbol) : null;

    if (!NEWS_CATEGORIES.has(category) || (parsedSymbol && 'error' in parsedSymbol)) {
      return NextResponse.json({ error: 'Invalid news query' }, { status: 400 });
    }
    const symbol = parsedSymbol && 'value' in parsedSymbol ? parsedSymbol.value : null;
    
    // Never fall back to a NEXT_PUBLIC variable here: anything with that
    // prefix is bundled into browser code and would expose the Finnhub key.
    const token = process.env.FINNHUB_API_KEY;
    
    if (!token) {
      return NextResponse.json(
        { error: 'API key not configured' },
        { status: 500 }
      );
    }

    let url: string;
    
    // If symbol is provided, fetch company-specific news
    if (symbol) {
      const today = new Date();
      const lastWeek = new Date(today);
      lastWeek.setDate(today.getDate() - 7);
      
      const toDate = today.toISOString().split('T')[0];
      const fromDate = lastWeek.toISOString().split('T')[0];
      
      url = `${FINNHUB_BASE_URL}/company-news?symbol=${encodeURIComponent(symbol)}&from=${fromDate}&to=${toDate}&token=${token}`;
    } else {
      // Fetch category news
      url = `${FINNHUB_BASE_URL}/news?category=${encodeURIComponent(category)}&token=${token}`;
    }

    const response = await fetch(url, {
      next: { revalidate: 300 }, // Cache for 5 minutes
    });

    if (!response.ok) {
      throw new Error(`Finnhub API error: ${response.status}`);
    }

    const data = await response.json();
    
    // Validate and format articles
    const articles = (Array.isArray(data) ? data : [])
      .filter((article: any) => 
        article.headline && 
        article.summary && 
        article.url && 
        article.datetime
      )
      .map((article: any, index: number) => ({
        id: article.id || Date.now() + index,
        headline: article.headline.trim(),
        summary: article.summary.trim(),
        source: article.source || 'Market News',
        url: article.url,
        datetime: article.datetime,
        image: article.image || '',
        category: article.category || category,
        related: article.related || symbol || '',
      }))
      .slice(0, 50); // Limit to 50 articles

    return NextResponse.json(
      { articles, count: articles.length },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (error) {
    console.error('[v0] News API Error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch news', articles: [] },
      { status: 500 }
    );
  }
}
