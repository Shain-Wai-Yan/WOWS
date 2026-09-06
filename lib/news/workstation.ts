/* eslint-disable @typescript-eslint/no-explicit-any -- provider responses are untyped JSON */
import { getDateRange, validateArticle } from "@/lib/utils";
import type { WorkstationNewsArticle } from "@/lib/news/types";

import { FUTURES_ETF_MAP } from "@/lib/symbol-logo";

const FINNHUB_BASE_URL = "https://finnhub.io/api/v1";
const MAX_SYMBOLS = 8;
const MAX_ARTICLES = 9;

async function fetchCompanyNews(symbol: string, token: string): Promise<any[]> {
  const querySymbol = FUTURES_ETF_MAP[symbol] || symbol;
  const range = getDateRange(5);
  const url = `${FINNHUB_BASE_URL}/company-news?symbol=${encodeURIComponent(querySymbol)}&from=${range.from}&to=${range.to}&token=${token}`;
  const response = await fetch(url, { cache: "force-cache", next: { revalidate: 300 } });
  if (!response.ok) throw new Error(`Finnhub news request failed: ${response.status}`);
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

/** Strict workstation news: no general-news fallback is allowed here. */
export async function getWorkstationNews(symbols: string[]): Promise<{
  articles: WorkstationNewsArticle[];
  unavailableSymbols: string[];
}> {
  const cleanSymbols = Array.from(new Set(
    symbols
      .map((symbol) => symbol.trim().toUpperCase())
      .filter((symbol) => /^[A-Z0-9.\-=]{1,24}$/.test(symbol)),
  )).slice(0, MAX_SYMBOLS);

  if (cleanSymbols.length === 0) return { articles: [], unavailableSymbols: [] };

  const token = process.env.FINNHUB_API_KEY;
  if (!token) return { articles: [], unavailableSymbols: cleanSymbols };

  const bySymbol = await Promise.all(cleanSymbols.map(async (symbol) => {
    try {
      const articles = (await fetchCompanyNews(symbol, token))
        .filter(validateArticle)
        .sort((a, b) => (b.datetime ?? 0) - (a.datetime ?? 0));
      return { symbol, articles };
    } catch (error) {
      console.error(`[workstation-news] failed for ${symbol}`, error);
      return { symbol, articles: [] };
    }
  }));

  const unavailableSymbols = bySymbol.filter(({ articles }) => articles.length === 0).map(({ symbol }) => symbol);
  const cursors = new Map(cleanSymbols.map((symbol) => [symbol, 0]));
  const selected: Array<{ symbol: string; article: any }> = [];
  const seen = new Set<string>();

  while (selected.length < MAX_ARTICLES) {
    let selectedInRound = false;
    for (const { symbol, articles } of bySymbol) {
      const cursor = cursors.get(symbol) ?? 0;
      const article = articles[cursor];
      if (!article) continue;
      cursors.set(symbol, cursor + 1);
      const key = `${article.id ?? ""}|${article.url}|${article.headline}`;
      if (seen.has(key)) continue;
      seen.add(key);
      selected.push({ symbol, article });
      selectedInRound = true;
      if (selected.length >= MAX_ARTICLES) break;
    }
    if (!selectedInRound) break;
  }

  return {
    unavailableSymbols,
    articles: selected.map(({ symbol, article }) => ({
      id: `${symbol}-${article.id ?? article.datetime}-${encodeURIComponent(article.headline).slice(0, 24)}`,
      symbol,
      headline: article.headline.trim(),
      source: article.source?.trim() || "Market News",
      url: article.url,
      publishedAt: article.datetime,
      summary: article.summary?.trim(),
      imageUrl: article.image || undefined,
    })).sort((a, b) => b.publishedAt - a.publishedAt),
  };
}
