/* eslint-disable @typescript-eslint/no-explicit-any -- provider responses are untyped JSON */
import { getDateRange, validateArticle } from "../utils.ts";
import type {
  WorkstationNewsArticle,
  WorkstationNewsResponse,
  WorkstationSymbolInfo,
} from "./types.ts";
import { FUTURES_ETF_MAP, displaySymbol } from "../symbol-logo.ts";
import { isCryptoAsset, getCryptoBase } from "../instruments/crypto-symbol.ts";
import { queryCryptoNews } from "../market-engine/crypto-news/index.ts";
import { getMarketStories } from "./service.ts";
import { decodeHtmlEntities } from "./html-decode.ts";

const FINNHUB_BASE_URL = "https://finnhub.io/api/v1";
const MAX_SYMBOLS = 16;
const MAX_ARTICLES_PER_SYMBOL = 10;
const MAX_TOTAL_ARTICLES = 50;

async function fetchCompanyNews(symbol: string, token: string): Promise<any[]> {
  const querySymbol = FUTURES_ETF_MAP[symbol] || symbol;
  const range = getDateRange(5);
  const url = `${FINNHUB_BASE_URL}/company-news?symbol=${encodeURIComponent(querySymbol)}&from=${range.from}&to=${range.to}&token=${token}`;
  const response = await fetch(url, { cache: "force-cache", next: { revalidate: 300 } });
  if (!response.ok) throw new Error(`Finnhub news request failed: ${response.status}`);
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

interface ParsedTarget {
  raw: string;
  clean: string;
  base: string;
  isCrypto: boolean;
  label: string;
}

function parseSymbolTarget(raw: string): ParsedTarget {
  const trimmed = raw.trim();
  const upper = trimmed.toUpperCase();
  const unqualified = upper.includes(":") ? upper.split(":").slice(1).join(":") : upper;
  const isCrypto = isCryptoAsset(upper) || isCryptoAsset(unqualified);
  const cryptoBase = isCrypto
    ? (getCryptoBase(upper) || getCryptoBase(unqualified) || unqualified.replace(/[-/_]/g, "").replace(/USDT$|USDC$|USD$/i, ""))
    : null;

  return {
    raw: trimmed,
    clean: unqualified,
    base: isCrypto ? (cryptoBase || unqualified) : unqualified,
    isCrypto,
    label: displaySymbol(unqualified),
  };
}

export interface GetWorkstationNewsOptions {
  allowExternalProvider?: boolean;
}

/**
 * Intelligent Workstation News Engine:
 * - Detects symbol types (Crypto vs. Broad / Equities / Commodities)
 * - Queries Crypto News Engine for crypto chart symbols with 24h pair performance
 * - Queries Curated Market Stories & Finnhub for equity/broad chart symbols
 * - Also provides dedicated broadStories and cryptoStories feeds for distinct views
 */
export async function getWorkstationNews(
  symbols: string[],
  options: GetWorkstationNewsOptions = {}
): Promise<WorkstationNewsResponse> {
  const { allowExternalProvider = true } = options;
  const uniqueSymbols = Array.from(new Set(
    symbols
      .map((s) => s.trim())
      .filter((s) => /^[A-Z0-9.\-=_:/]{1,32}$/i.test(s))
  )).slice(0, MAX_SYMBOLS);

  const targets = uniqueSymbols.map(parseSymbolTarget);
  const token = process.env.FINNHUB_API_KEY;

  // 1. Concurrently fetch symbol-specific stories across both engines
  const symbolFetchPromises = targets.map(async (target) => {
    try {
      if (target.isCrypto) {
        // Query dedicated crypto news engine
        const res = await queryCryptoNews({ symbol: target.base, limit: MAX_ARTICLES_PER_SYMBOL });
        let cryptoArticles = res.articles || [];

        // If specific symbol has few/no articles, look for matches in relatedAssets or general pulse
        if (cryptoArticles.length === 0) {
          const generalPulse = await queryCryptoNews({ limit: 20 });
          cryptoArticles = generalPulse.articles.filter(
            (a) => a.relatedAssets?.includes(target.base) || a.primaryAsset === target.base
          );
        }

        const mapped: WorkstationNewsArticle[] = cryptoArticles.map((art) => ({
          id: `crypto_${art.id}`,
          symbol: target.raw,
          headline: decodeHtmlEntities(art.title),
          source: art.source || "Crypto Wire",
          url: art.url,
          publishedAt: Math.floor(art.publishedAt / 1000),
          summary: decodeHtmlEntities(art.summary || ""),
          imageUrl: art.imageUrl || undefined,
          articleType: "crypto",
          primaryAsset: art.primaryAsset || target.base,
          primaryAssetChange: art.primaryAssetChange ?? null,
          sentiment: art.sentiment,
          sentimentScore: art.sentimentScore,
          clusterSize: art.clusterSize,
          relatedAssets: art.relatedAssets,
          sources: art.sources,
        }));

        const change24h = cryptoArticles.find((a) => a.primaryAssetChange != null)?.primaryAssetChange ?? null;

        return {
          target,
          articles: mapped,
          change24h,
        };
      } else {
        // Broad market / Equity / Commodity symbol
        const mappedSymbol = FUTURES_ETF_MAP[target.clean] || target.clean;
        let broadItems: WorkstationNewsArticle[] = [];

        // Try curated market stories first
        try {
          const stories = await getMarketStories({ symbol: mappedSymbol });
          if (stories && stories.length > 0) {
            broadItems = stories.slice(0, MAX_ARTICLES_PER_SYMBOL).map((story) => ({
              id: `broad_${story.id}`,
              symbol: target.raw,
              headline: decodeHtmlEntities(story.headline),
              source: story.primaryAuthority || story.sources?.[0]?.name || "Market Wire",
              url: story.url || story.sources?.[0]?.url || "#",
              publishedAt: Math.floor((story.firstReportedAt || story.lastUpdatedAt || Date.now()) / 1000),
              summary: decodeHtmlEntities(story.summary || ""),
              imageUrl: story.imageUrl || undefined,
              articleType: "broad",
              importance: (story.importance as any) || "MEDIUM",
              direction: (story.direction as any) || "NEUTRAL",
              category: story.category || "MARKET_ACTION",
            }));
          }
        } catch (err) {
          console.warn(`[workstation-news] getMarketStories failed for ${target.clean}:`, err);
        }

        // If no curated wire stories, fallback to Finnhub company news (only when external provider is authorized)
        if (broadItems.length === 0 && token && allowExternalProvider) {
          try {
            const rawCompanyNews = (await fetchCompanyNews(mappedSymbol, token))
              .filter(validateArticle)
              .sort((a, b) => (b.datetime ?? 0) - (a.datetime ?? 0))
              .slice(0, MAX_ARTICLES_PER_SYMBOL);

            broadItems = rawCompanyNews.map((art) => ({
              id: `broad_fh_${target.clean}_${art.id ?? art.datetime}`,
              symbol: target.raw,
              headline: decodeHtmlEntities(art.headline.trim()),
              source: art.source?.trim() || "Market News",
              url: art.url,
              publishedAt: art.datetime,
              summary: decodeHtmlEntities(art.summary?.trim() || ""),
              imageUrl: art.image || undefined,
              articleType: "broad",
              importance: "MEDIUM",
              direction: "NEUTRAL",
              category: "CORPORATE",
            }));
          } catch (err) {
            console.warn(`[workstation-news] Finnhub fallback failed for ${target.clean}:`, err);
          }
        }

        return {
          target,
          articles: broadItems,
          change24h: null,
        };
      }
    } catch (err) {
      console.error(`[workstation-news] processing failed for ${target.raw}:`, err);
      return {
        target,
        articles: [],
        change24h: null,
      };
    }
  });

  // 2. Concurrently fetch continuous Broad Wire & Crypto Wire feeds for workspace tabs
  const generalFeedsPromise = Promise.all([
    getMarketStories().then((res) => res.slice(0, 20)).catch(() => []),
    queryCryptoNews({ limit: 20 }).catch(() => ({ articles: [] })),
  ]);

  const [symbolResults, [generalMarketStories, generalCryptoPulse]] = await Promise.all([
    Promise.all(symbolFetchPromises),
    generalFeedsPromise,
  ]);

  // 3. Assemble symbol info metadata for UI pills & filter counts
  const symbolsInfo: WorkstationSymbolInfo[] = symbolResults.map(({ target, articles, change24h }) => ({
    symbol: target.raw,
    cleanSymbol: target.clean,
    label: target.label,
    assetType: target.isCrypto ? "crypto" : "broad",
    articleCount: articles.length,
    change24h,
  }));

  const unavailableSymbols = symbolResults
    .filter(({ articles }) => articles.length === 0)
    .map(({ target }) => target.raw);

  // 4. Interleave & sort chart symbol articles round-robin up to MAX_TOTAL_ARTICLES
  const cursors = new Map(symbolResults.map(({ target }) => [target.raw, 0]));
  const selectedArticles: WorkstationNewsArticle[] = [];
  const seenHeadlines = new Set<string>();

  while (selectedArticles.length < MAX_TOTAL_ARTICLES) {
    let addedInRound = false;
    for (const { target, articles } of symbolResults) {
      const cursor = cursors.get(target.raw) ?? 0;
      const article = articles[cursor];
      if (!article) continue;
      cursors.set(target.raw, cursor + 1);

      const normHeadline = article.headline.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!seenHeadlines.has(normHeadline)) {
        seenHeadlines.add(normHeadline);
        selectedArticles.push(article);
        addedInRound = true;
      }
      if (selectedArticles.length >= MAX_TOTAL_ARTICLES) break;
    }
    if (!addedInRound) break;
  }

  // Sort final chart articles chronologically (newest first)
  selectedArticles.sort((a, b) => b.publishedAt - a.publishedAt);

  // If no symbol-specific articles were found for the open charts (e.g. an unlisted index,
  // custom token, or quiet ticker), supply top broad market stories so the news wire is always populated & scrollable
  if (selectedArticles.length === 0 && generalMarketStories.length > 0) {
    for (const story of generalMarketStories.slice(0, 15)) {
      selectedArticles.push({
        id: `wire_fallback_${story.id}`,
        symbol: story.tickers?.[0] || uniqueSymbols[0] || "MARKET",
        headline: decodeHtmlEntities(story.headline),
        source: story.primaryAuthority || story.sources?.[0]?.name || "Market Wire",
        url: story.url || story.sources?.[0]?.url || "#",
        publishedAt: Math.floor((story.firstReportedAt || story.lastUpdatedAt || Date.now()) / 1000),
        summary: decodeHtmlEntities(story.summary || ""),
        imageUrl: story.imageUrl || undefined,
        articleType: "broad",
        importance: (story.importance as any) || "MEDIUM",
        direction: (story.direction as any) || "NEUTRAL",
        category: story.category || "MARKET_ACTION",
      });
    }
    selectedArticles.sort((a, b) => b.publishedAt - a.publishedAt);
  }

  // 5. Format the dedicated Broad Wire articles
  const broadStories: WorkstationNewsArticle[] = generalMarketStories.map((story) => ({
    id: `wire_broad_${story.id}`,
    symbol: story.tickers?.[0] || "MARKET",
    headline: decodeHtmlEntities(story.headline),
    source: story.primaryAuthority || story.sources?.[0]?.name || "Market Wire",
    url: story.url || story.sources?.[0]?.url || "#",
    publishedAt: Math.floor((story.firstReportedAt || story.lastUpdatedAt || Date.now()) / 1000),
    summary: decodeHtmlEntities(story.summary || ""),
    imageUrl: story.imageUrl || undefined,
    articleType: "broad",
    importance: (story.importance as any) || "MEDIUM",
    direction: (story.direction as any) || "NEUTRAL",
    category: story.category || "MARKET_ACTION",
  }));

  // 6. Format the dedicated Crypto Wire articles
  const cryptoStories: WorkstationNewsArticle[] = (generalCryptoPulse.articles || []).map((art) => ({
    id: `wire_crypto_${art.id}`,
    symbol: art.primaryAsset || "CRYPTO",
    headline: decodeHtmlEntities(art.title),
    source: art.source || "Crypto Wire",
    url: art.url,
    publishedAt: Math.floor(art.publishedAt / 1000),
    summary: decodeHtmlEntities(art.summary || ""),
    imageUrl: art.imageUrl || undefined,
    articleType: "crypto",
    primaryAsset: art.primaryAsset || undefined,
    primaryAssetChange: art.primaryAssetChange ?? null,
    sentiment: art.sentiment,
    sentimentScore: art.sentimentScore,
    clusterSize: art.clusterSize,
    relatedAssets: art.relatedAssets,
    sources: art.sources,
  }));

  return {
    articles: selectedArticles,
    broadStories,
    cryptoStories,
    symbolsInfo,
    unavailableSymbols,
  };
}
