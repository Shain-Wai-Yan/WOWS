/**
 * WOWS Crypto News Engine - Core Types and DTOs
 * Architecture:
 *   Providers -> Ingestion Adapters -> Normalizer -> Entity Resolution ->
 *   Taxonomy/Topic Tagger -> Dedupe/Event Clusterer -> Cache/Archive -> API & UI / AI
 */

export type NewsCategory =
  | 'MACRO'            // Fed, central banks, interest rates, Treasury yields, inflation, USD
  | 'CRYPTO_POLICY'    // SEC, CFTC, Clarity Act, regulation, legislation, enforcement
  | 'MARKET_STRUCTURE' // ETF flows, liquidations, institutional custody, exchange listings/hacks
  | 'ASSET'            // Direct coin/token developments, upgrades, mainnets, partnerships
  | 'GENERAL';         // Broad market updates

export type NewsSentiment = 'bullish' | 'bearish' | 'neutral';

/** Intermediate format emitted by all provider adapters */
export interface RawNewsItem {
  id?: string | number;
  provider: 'finnhub' | 'cryptopanic' | 'publisher_feed';
  title: string;
  summary: string;
  url: string;
  publishedAt: number; // UTC unix ms
  source: string;
  rawCategories?: string[];
  rawSymbols?: string[];
  imageUrl?: string;
}

/** Resolved asset linked to WOWS Market Engine universe */
export interface ResolvedAsset {
  symbol: string;         // Canonical ticker e.g. 'BTC', 'ETH', 'SOL'
  name: string;           // Asset name e.g. 'Bitcoin'
  isPrimary: boolean;     // Main subject of the headline
  relevanceScore: number; // 0.0 - 1.0 confidence
}

/** Cluster source when multiple publishers report the same story */
export interface ClusterSource {
  source: string;
  url: string;
  publishedAt: number;
}

/** Fully normalized and enriched news article */
export interface NormalizedCryptoNews {
  id: string;                         // Deterministic hash based on event signature
  title: string;                      // Clean, entity-unscathed headline
  summary: string;                    // Clean plaintext summary
  url: string;                        // Canonical or primary link
  source: string;                     // Primary publisher (e.g. 'Cointelegraph', 'Decrypt')
  publishedAt: number;                // UTC timestamp ms
  primaryAsset: string | null;        // Primary ticker (e.g. 'BTC') or null for macro
  primaryAssetChange?: number | null; // Live 24h percentage change from Market Pulse
  relatedAssets: string[];            // All detected symbols e.g. ['BTC', 'ETH', 'ONDO']
  categories: NewsCategory[];         // Taxonomy tags
  sentiment: NewsSentiment;           // Detected market tone
  sentimentScore: number;             // -1.0 to 1.0
  sources: ClusterSource[];           // All publishers covering this cluster
  clusterSize: number;                // 1 if unique, >1 if syndicated/clustered
  mentionsCount?: number;             // Annotated at query time against user's pairs
  imageUrl?: string;                  // Featured hero image preview URL
}

export interface NewsQueryOptions {
  tab?: 'all' | 'macro' | 'your_assets';
  symbol?: string;          // Specific coin filter (e.g. 'BTC')
  watchlist?: string[];     // User's watched symbols for 'your_assets' tab & mention counts
  search?: string;          // Full-text query
  limit?: number;           // Defaults to 40
  offset?: number;          // Pagination
  forceRefresh?: boolean;   // Refresh stored read cache only; never starts provider ingestion
}

export interface NewsQueryResponse {
  s: 'ok' | 'error';
  total: number;
  returned: number;
  articles: NormalizedCryptoNews[];
  macroCount: number;
  yourAssetsCount: number;
  allCount: number;
  timestamp: number;
  latestPublishedAt: number | null;
}
