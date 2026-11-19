import type { MarketStory, NewsArticle } from './types.ts';
import { NEWS_SOURCES } from './sources.ts';
import { fetchRssFeed } from './ingestion/rss-fetcher.ts';
import { resolveEntitiesAndTickers, isValidTickerSymbol } from './entity-resolver.ts';
import { clusterArticlesIntoStories } from './clustering.ts';
import { getNewsAIProvider } from './ai/nvidia-nim.ts';
import { mapWithConcurrency } from '../async/concurrency.ts';
import type { FeedCache } from './ingestion/feed-cache.ts';

const FEED_CONCURRENCY = 8;
const MAX_AI_ENRICHMENT_BATCH = Number(process.env.NEWS_AI_MAX_BATCH_SIZE) || 4;
const AI_TIMEOUT_MS = Number(process.env.NEWS_AI_AGGREGATOR_TIMEOUT_MS) || 8000;
const recentFeeds = new Map<string, { fetchedAt: number; articles: NewsArticle[] }>();

/**
 * Executes a full news collection, entity resolution, and story clustering cycle.
 */
export async function collectAndClusterNews(options: { signal?: AbortSignal; enrich?: boolean; respectSourceIntervals?: boolean; feedCache?: FeedCache } = {}): Promise<MarketStory[]> {
  // 1. Fetch from all registered sources concurrently with bounded concurrency
  const nestedArticles = await mapWithConcurrency(
    NEWS_SOURCES,
    FEED_CONCURRENCY,
    async (source) => {
      if (options.signal?.aborted) return [];
      try {
        const recent = options.respectSourceIntervals ? recentFeeds.get(source.id) : undefined;
        if (recent && Date.now() - recent.fetchedAt < source.refreshSeconds * 1000) return recent.articles;
        const articles = await fetchRssFeed(source, options.signal, options.feedCache);
        if (options.respectSourceIntervals && articles.length) recentFeeds.set(source.id, { fetchedAt: Date.now(), articles });
        return articles;
      } catch (err) {
        console.warn(`[NewsAggregator] Failed to fetch source ${source.id}:`, err);
        return [];
      }
    }
  );

  const flatArticles = nestedArticles.flat();
  if (flatArticles.length === 0) {
    return [];
  }

  // 2. Resolve entities and tickers on each article
  const enrichedArticles: NewsArticle[] = flatArticles.map((article) => {
    const combinedText = `${article.headline} ${article.summary}`;
    const resolution = resolveEntitiesAndTickers(combinedText);
    return {
      ...article,
      tickers: resolution.tickers,
      entities: resolution.detectedEntities,
    };
  });

  // 3. Cluster articles into consolidated MarketStory objects
  const stories = clusterArticlesIntoStories(enrichedArticles);

  // 4. Optional AI Enrichment (Strictly bounded and fail-open)
  const aiProvider = options.enrich === false ? null : getNewsAIProvider();
  if (aiProvider && stories.length > 0) {
    // Select top stories for AI enrichment (prioritizing high/critical importance, but filling with fresh stories)
    const sortedCandidates = [...stories].sort((a, b) => {
      const impWeight = (imp: string) => (imp === 'CRITICAL' ? 3 : imp === 'HIGH' ? 2 : imp === 'MEDIUM' ? 1 : 0);
      return impWeight(b.importance) - impWeight(a.importance);
    });
    const candidateStories = sortedCandidates.slice(0, MAX_AI_ENRICHMENT_BATCH);

    if (candidateStories.length > 0) {
      try {
        const CHUNK_SIZE = 2;
        const chunks: Array<Array<{ storyId: string; headline: string; summary: string; primaryAuthority: string }>> = [];
        for (let i = 0; i < candidateStories.length; i += CHUNK_SIZE) {
          const chunk = candidateStories.slice(i, i + CHUNK_SIZE);
          chunks.push(
            chunk.map((s) => ({
              storyId: s.id,
              headline: s.headline,
              summary: s.summary,
              primaryAuthority: s.primaryAuthority,
            }))
          );
        }

        const abortController = new AbortController();
        const timeoutId = setTimeout(() => abortController.abort(), AI_TIMEOUT_MS);

        try {
          const chunkResultsList = await Promise.all(
            chunks.map((c) => aiProvider.enrichStories(c, abortController.signal))
          );

          const aiResults = new Map();
          for (const chunkMap of chunkResultsList) {
            for (const [id, val] of chunkMap.entries()) {
              aiResults.set(id, val);
            }
          }

          for (const story of stories) {
            const aiData = aiResults.get(story.id);
            if (aiData) {
              story.category = aiData.eventCategory;
              story.importance = aiData.importance;
              story.direction = aiData.direction;
              story.confidence = aiData.confidence;
              if (aiData.impactSummary) {
                story.impactSummary = aiData.impactSummary;
              }
              if (aiData.tradingImplication) {
                story.tradingImplication = aiData.tradingImplication;
              }
              if (aiData.affectedTickers.length > 0) {
                const combined = [...story.tickers, ...aiData.affectedTickers].filter(isValidTickerSymbol);
                story.tickers = Array.from(new Set(combined)).slice(0, 8);
              }
              if (aiData.macroAssets.length > 0) {
                story.macroAssets = Array.from(new Set([...story.macroAssets, ...aiData.macroAssets]));
              }
              story.isAiEnriched = true;
            }
          }
        } finally {
          clearTimeout(timeoutId);
        }
      } catch (err) {
        console.warn('[NewsAggregator] AI enrichment failed, keeping deterministic baseline:', err);
      }
    }
  }

  return stories;
}
