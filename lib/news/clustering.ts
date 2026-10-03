import type { NewsArticle, MarketStory, MarketStorySource, StoryStatus, EventCategory, MarketDirection } from './types.ts';
import { NEWS_SOURCES } from './sources.ts';
import { classifyHeadline } from './deterministic-rules.ts';
import { isValidTickerSymbol } from './entity-resolver.ts';

const FINANCIAL_STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'he',
  'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the', 'to', 'was', 'were', 'will',
  'with', 'says', 'said', 'amid', 'reports', 'report', 'after', 'before', 'update',
  'breaking', 'daily', 'new', 'more', 'about', 'over', 'into', 'than', 'could',
  'shares', 'stock', 'stocks', 'market', 'markets', 'company', 'companies',
]);

const TIME_WINDOW_MS = (Number(process.env.NEWS_CLUSTER_TIME_WINDOW_HOURS) || 12) * 60 * 60 * 1000;
const JACCARD_THRESHOLD = Number(process.env.NEWS_CLUSTER_JACCARD_THRESHOLD) || 0.40;

const sourceConfigMap = new Map(NEWS_SOURCES.map((s) => [s.id, s]));

/**
 * Tokenizes a string into a set of lowercased significant words.
 */
function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^\w\s$]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !FINANCIAL_STOPWORDS.has(w));
  return new Set(words);
}

/**
 * Extracts substantive event content tokens by filtering out stopwords,
 * ticker symbols, and corporate entity names so entity co-occurrence
 * does not create false lexical similarity.
 */
function extractContentTokens(
  headline: string,
  summary: string = '',
  entities: string[] = [],
  tickers: string[] = []
): Set<string> {
  const entityTerms = new Set([
    ...tickers.map((t) => t.toLowerCase()),
    ...entities.flatMap((e) => e.toLowerCase().split(/\s+/)),
  ]);

  const rawTokens = tokenize(`${headline} ${summary}`);
  const content = new Set<string>();
  for (const t of rawTokens) {
    if (!entityTerms.has(t) && t.length > 2) {
      content.add(t);
    }
  }
  return content;
}

/**
 * Computes Jaccard similarity between two token sets.
 */
function jaccardSimilarity(setA: Set<string>, setB: Set<string>): number {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersectionSize = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersectionSize += 1;
    }
  }
  const unionSize = setA.size + setB.size - intersectionSize;
  return unionSize > 0 ? intersectionSize / unionSize : 0;
}

function areCategoriesCompatible(catA?: string, catB?: string): boolean {
  if (!catA || !catB) return true;
  if (catA === 'MARKET_ACTION' || catB === 'MARKET_ACTION') return true;
  if (catA === catB) return true;

  // Macro economy and monetary policy frequently cover identical central bank data
  if (
    (catA === 'MONETARY_POLICY' && catB === 'MACRO_ECONOMY') ||
    (catA === 'MACRO_ECONOMY' && catB === 'MONETARY_POLICY')
  ) {
    return true;
  }

  // Energy commodities and macro economy can overlap for oil shock inflation
  if (
    (catA === 'ENERGY_COMMODITIES' && catB === 'MACRO_ECONOMY') ||
    (catA === 'MACRO_ECONOMY' && catB === 'ENERGY_COMMODITIES')
  ) {
    return true;
  }

  return false;
}

function areDirectionsCompatible(dirA: string, dirB: string): boolean {
  if (dirA === 'NEUTRAL' || dirB === 'NEUTRAL') return true;
  if (dirA === 'MIXED_VOLATILE' || dirB === 'MIXED_VOLATILE') return true;
  if (dirA === dirB) return true;
  // A clear BULLISH beat and a clear BEARISH probe/miss cannot be the same single event
  return false;
}

interface ClusterGroup {
  articles: NewsArticle[];
  tokens: Set<string>;
  contentTokens: Set<string>;
  category: EventCategory;
  direction: MarketDirection;
  allTickers: Set<string>;
  allMacroAssets: Set<string>;
  allEntities: Set<string>;
  firstReportedAt: number;
  lastUpdatedAt: number;
}

/**
 * Event-aware cluster matcher:
 * Validates temporal proximity, category compatibility, directional harmony,
 * and genuine event predicate alignment (preventing false collapse of disparate
 * stories about the same mega-cap stock).
 */
function matchesCluster(
  article: NewsArticle,
  cluster: ClusterGroup,
  articleTokens: Set<string>,
  articleContentTokens: Set<string>,
  articleCategory: EventCategory,
  articleDirection: MarketDirection
): boolean {
  // 1. Time window constraint
  const timeDiff = Math.abs(article.publishedAt - cluster.lastUpdatedAt);
  if (timeDiff > TIME_WINDOW_MS) {
    return false;
  }

  // 2. Category compatibility hard veto
  if (!areCategoriesCompatible(articleCategory, cluster.category)) {
    return false;
  }

  // 3. Directional incompatibility hard veto
  if (!areDirectionsCompatible(articleDirection, cluster.direction)) {
    return false;
  }

  // Overlap metrics
  let sharedEntities = 0;
  for (const ent of article.entities) {
    if (cluster.allEntities.has(ent)) {
      sharedEntities += 1;
    }
  }

  let sharedTickers = 0;
  for (const ticker of article.tickers) {
    if (cluster.allTickers.has(ticker)) {
      sharedTickers += 1;
    }
  }

  // Lexical similarities
  const overallSimilarity = jaccardSimilarity(articleTokens, cluster.tokens);
  const contentSimilarity = jaccardSimilarity(articleContentTokens, cluster.contentTokens);

  let sharedContentTokenCount = 0;
  for (const token of articleContentTokens) {
    if (cluster.contentTokens.has(token)) {
      sharedContentTokenCount += 1;
    }
  }

  // ── Condition A: High overall headline Jaccard similarity (direct syndication)
  if (overallSimilarity >= JACCARD_THRESHOLD) {
    return true;
  }

  // ── Condition B: Shared company/ticker + distinctive event content overlap
  // Requires both: entity linkage AND substantive event vocabulary (prevents merging GPU launch with antitrust)
  if ((sharedTickers >= 1 || sharedEntities >= 1) && articleCategory === cluster.category) {
    if (sharedContentTokenCount >= 2 || (sharedContentTokenCount >= 1 && contentSimilarity >= 0.15)) {
      return true;
    }
  }

  // ── Condition C: Multi-entity co-occurrence (e.g. MSFT + OpenAI, or Apple + DOJ)
  if (sharedEntities >= 2 && (sharedContentTokenCount >= 1 || contentSimilarity >= 0.10)) {
    return true;
  }

  // ── Condition D: Broad Macro / Monetary policy consensus overlap
  if (
    (articleCategory === 'MONETARY_POLICY' || articleCategory === 'MACRO_ECONOMY') &&
    cluster.category === articleCategory
  ) {
    let sharedMacro = 0;
    const initialMacro = classifyHeadline(article.headline, article.summary).macroAssets || [];
    for (const m of initialMacro) {
      if (cluster.allMacroAssets.has(m)) sharedMacro += 1;
    }
    if (sharedMacro >= 2 && (sharedContentTokenCount >= 1 || overallSimilarity >= 0.20)) {
      return true;
    }
  }

  return false;
}

/**
 * Clusters a list of articles into consolidated MarketStory objects.
 */
export function clusterArticlesIntoStories(articles: NewsArticle[]): MarketStory[] {
  if (!articles || articles.length === 0) return [];

  // Sort articles chronologically
  const sorted = [...articles].sort((a, b) => a.publishedAt - b.publishedAt);
  const clusters: ClusterGroup[] = [];

  for (const article of sorted) {
    const articleTokens = tokenize(article.headline);
    const classification = classifyHeadline(article.headline, article.summary);
    const articleCategory = (article.category as EventCategory) || (article.rawCategory as EventCategory) || classification.category;
    const articleDirection = classification.direction;
    const articleContentTokens = extractContentTokens(article.headline, article.summary, article.entities, article.tickers);
    const initialMacro = classification.macroAssets || [];

    let matchedCluster: ClusterGroup | null = null;

    for (const cluster of clusters) {
      if (
        matchesCluster(
          article,
          cluster,
          articleTokens,
          articleContentTokens,
          articleCategory,
          articleDirection
        )
      ) {
        matchedCluster = cluster;
        break;
      }
    }

    if (matchedCluster) {
      matchedCluster.articles.push(article);
      matchedCluster.lastUpdatedAt = Math.max(matchedCluster.lastUpdatedAt, article.publishedAt);
      matchedCluster.firstReportedAt = Math.min(matchedCluster.firstReportedAt, article.publishedAt);
      for (const t of articleTokens) matchedCluster.tokens.add(t);
      for (const ct of articleContentTokens) matchedCluster.contentTokens.add(ct);
      for (const tick of article.tickers) {
        if (isValidTickerSymbol(tick)) matchedCluster.allTickers.add(tick);
      }
      for (const ent of article.entities) matchedCluster.allEntities.add(ent);
      for (const m of initialMacro) matchedCluster.allMacroAssets.add(m);
    } else {
      clusters.push({
        articles: [article],
        tokens: articleTokens,
        contentTokens: articleContentTokens,
        category: articleCategory,
        direction: articleDirection,
        allTickers: new Set(article.tickers.filter(isValidTickerSymbol)),
        allMacroAssets: new Set(initialMacro),
        allEntities: new Set(article.entities),
        firstReportedAt: article.publishedAt,
        lastUpdatedAt: article.publishedAt,
      });
    }
  }

  // Convert clusters into MarketStory objects
  const stories: MarketStory[] = clusters.map((cluster, index) => {
    // Determine highest headline priority (lowest numerical priority value)
    let bestHeadlineArticle = cluster.articles[0];
    let bestHeadlineRank = 999;

    // Determine highest source authority (lowest numerical authority value)
    let bestAuthorityArticle = cluster.articles[0];
    let bestAuthorityRank = 999;

    const sourcesMap = new Map<string, MarketStorySource>();

    for (const art of cluster.articles) {
      const cfg = sourceConfigMap.get(art.sourceId);
      const headlineRank = cfg?.headlinePriority ?? 2;
      const authorityRank = cfg?.sourceAuthority ?? 2;

      if (headlineRank < bestHeadlineRank) {
        bestHeadlineRank = headlineRank;
        bestHeadlineArticle = art;
      }

      if (authorityRank < bestAuthorityRank) {
        bestAuthorityRank = authorityRank;
        bestAuthorityArticle = art;
      }

      if (!sourcesMap.has(art.sourceName)) {
        sourcesMap.set(art.sourceName, {
          sourceId: art.sourceId,
          name: art.sourceName,
          url: art.url,
          tier: art.sourceTier,
          reportedAt: art.publishedAt,
        });
      }
    }

    // Deterministic classification based on best headline and summary
    const classification = classifyHeadline(
      bestHeadlineArticle.headline,
      bestHeadlineArticle.summary
    );

    // Lifecycle status
    const duration = cluster.lastUpdatedAt - cluster.firstReportedAt;
    let status: StoryStatus = 'STABLE';
    if (duration > 2 * 60 * 60 * 1000 && cluster.articles.length >= 2) {
      status = 'DEVELOPING';
    }

    const storyImage = bestHeadlineArticle.imageUrl || cluster.articles.find((a) => a.imageUrl)?.imageUrl;
    const storyUrl = bestHeadlineArticle.url || cluster.articles[0]?.url;

    return {
      id: `story_${cluster.firstReportedAt}_${index}_${bestHeadlineArticle.id.slice(4, 10)}`,
      headline: bestHeadlineArticle.headline,
      summary: bestHeadlineArticle.summary || bestAuthorityArticle.summary,
      url: storyUrl,
      imageUrl: storyImage,
      status,
      category: (cluster.category as EventCategory) || classification.category,
      importance: classification.importance,
      confidence: 0.85,
      primaryAuthority: bestAuthorityArticle.sourceName,
      tickers: Array.from(cluster.allTickers).filter(isValidTickerSymbol).slice(0, 8),
      macroAssets: Array.from(cluster.allMacroAssets).slice(0, 6),
      direction: classification.direction,
      impactSummary: classification.impactSummary,
      firstReportedAt: cluster.firstReportedAt,
      lastUpdatedAt: cluster.lastUpdatedAt,
      sourceCount: sourcesMap.size,
      sources: Array.from(sourcesMap.values()).sort((a, b) => a.reportedAt - b.reportedAt),
      isAiEnriched: false,
    };
  });

  // Return stories sorted by latest update (newest stories first)
  return stories.sort((a, b) => b.lastUpdatedAt - a.lastUpdatedAt);
}
