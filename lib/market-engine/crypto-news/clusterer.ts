import type { NormalizedCryptoNews, ClusterSource } from './types.ts';
import type { NormalizedIntermediate } from './normalizer.ts';
import { resolveEntities } from './entity-resolver.ts';
import { tagArticleTaxonomy } from './taxonomy-tagger.ts';

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from',
  'has', 'he', 'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the',
  'to', 'was', 'were', 'will', 'with', 'after', 'amid', 'over', 'into',
]);

/**
 * Tokenizes headline into clean feature words
 */
function tokenizeHeadline(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
  return new Set(words);
}

/**
 * Jaccard word set similarity between two headlines
 */
function computeHeadlineSimilarity(tokensA: Set<string>, tokensB: Set<string>): number {
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

const CLUSTER_WINDOW_MS = 24 * 3600 * 1000; // 24 hours
const SIMILARITY_THRESHOLD = 0.62; // 62% token overlap

export function deduplicateAndClusterArticles(
  rawList: NormalizedIntermediate[]
): NormalizedCryptoNews[] {
  // Sort chronologically descending (newest first)
  const sorted = [...rawList].sort((a, b) => b.publishedAt - a.publishedAt);
  const clusters: NormalizedCryptoNews[] = [];
  const byUrl = new Map<string, NormalizedCryptoNews>();
  const clusterTokens = new Map<NormalizedCryptoNews, Set<string>>();

  for (const item of sorted) {
    const itemTokens = tokenizeHeadline(item.title);
    let matchedCluster: NormalizedCryptoNews | null = byUrl.get(item.canonicalUrl) ?? null;

    // Check if this item belongs to an existing event cluster
    for (const cluster of matchedCluster ? [] : clusters) {
      // 1. Exact canonical URL match
      if (cluster.url === item.canonicalUrl) {
        matchedCluster = cluster;
        break;
      }

      // 2. Published within 24h of each other
      const timeDiff = Math.abs(cluster.publishedAt - item.publishedAt);
      if (timeDiff <= CLUSTER_WINDOW_MS) {
        const sim = computeHeadlineSimilarity(itemTokens, clusterTokens.get(cluster)!);

        if (sim >= SIMILARITY_THRESHOLD) {
          matchedCluster = cluster;
          break;
        }
      }
    }

    const currentSource: ClusterSource = {
      source: item.source,
      url: item.url,
      publishedAt: item.publishedAt,
    };

    if (matchedCluster) {
      byUrl.set(item.canonicalUrl, matchedCluster);
      // Add source to cluster if not already present
      if (!matchedCluster.sources.some((s) => s.source.toLowerCase() === item.source.toLowerCase())) {
        matchedCluster.sources.push(currentSource);
        matchedCluster.clusterSize = matchedCluster.sources.length;
      }
      if (!matchedCluster.imageUrl && item.imageUrl) {
        matchedCluster.imageUrl = item.imageUrl;
      }
    } else {
      // Create new event cluster
      const entities = resolveEntities(item.title, item.summary, item.rawSymbols);
      const taxonomy = tagArticleTaxonomy(item.title, item.summary);

      const cluster: NormalizedCryptoNews = {
        id: item.id,
        title: item.title,
        summary: item.summary,
        url: item.canonicalUrl || item.url,
        source: item.source,
        publishedAt: item.publishedAt,
        primaryAsset: entities.primaryAsset,
        relatedAssets: entities.relatedAssets,
        categories: taxonomy.categories,
        sentiment: taxonomy.sentiment,
        sentimentScore: taxonomy.sentimentScore,
        sources: [currentSource],
        clusterSize: 1,
        imageUrl: item.imageUrl,
      };
      clusters.push(cluster);
      byUrl.set(item.canonicalUrl, cluster);
      clusterTokens.set(cluster, itemTokens);
    }
  }

  return clusters;
}
