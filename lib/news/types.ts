export type SourceTier = 'primary' | 'media' | 'specialized' | 'aggregator';

export type EventCategory =
  | 'MONETARY_POLICY'
  | 'REGULATORY'
  | 'EARNINGS'
  | 'MACRO_ECONOMY'
  | 'GEOPOLITICS_TRADE'
  | 'ENERGY_COMMODITIES'
  | 'TECH_INNOVATION'
  | 'CRYPTO_MARKETS'
  | 'MARKET_ACTION';

export type StoryImportance = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type StoryStatus = 'DEVELOPING' | 'STABLE' | 'RESOLVED';
export type MarketDirection = 'BULLISH' | 'BEARISH' | 'MIXED_VOLATILE' | 'NEUTRAL';

export interface NewsArticle {
  id: string; // SHA-1 of canonical URL
  headline: string;
  summary: string;
  sourceId: string;
  sourceName: string;
  sourceTier: SourceTier;
  url: string;
  canonicalUrl: string; // Stripped of query params and anchors
  publishedAt: number; // Publisher timestamp (epoch ms)
  fetchedAt: number; // WOWS ingestion timestamp (epoch ms)
  language?: string;
  author?: string;
  imageUrl?: string;
  tickers: string[];
  entities: string[];
  rawCategory?: string;
  category?: string;
}

export interface MarketStorySource {
  sourceId: string;
  name: string;
  url: string;
  tier: SourceTier;
  reportedAt: number;
}

export interface MarketStory {
  id: string; // Deterministic cluster ID or UUID
  headline: string; // Highest headlinePriority source
  summary: string; // Authoritative summary
  url?: string;
  imageUrl?: string;

  status: StoryStatus;
  category: EventCategory;
  importance: StoryImportance;
  confidence: number; // 0.0 - 1.0

  // Entity & Asset Mapping
  primaryAuthority: string; // e.g., "Federal Reserve", "SEC", "CNBC"
  tickers: string[]; // Specific equities (e.g. ['NVDA', 'AMD', 'TSM'])
  macroAssets: string[]; // Macro/ETF proxies (e.g. ['SPY', 'QQQ', 'TLT', 'DXY', 'GLD', 'BTC'])

  // Market Impact
  direction: MarketDirection;
  impactSummary?: string;
  tradingImplication?: string;

  // Attribution & Syndication Timeline
  firstReportedAt: number;
  lastUpdatedAt: number;
  sourceCount: number;
  sources: MarketStorySource[];

  isAiEnriched: boolean;
}

export interface NewsSourceConfig {
  id: string;
  name: string;
  url: string;
  type: 'rss' | 'api' | 'search';
  category: EventCategory;
  region: 'US' | 'GLOBAL' | 'ASIA';
  tier: SourceTier;

  // Separation of factual authority vs display headline readability
  sourceAuthority: number; // 1 (Highest: SEC, Fed) to 4 (Aggregators)
  headlinePriority: number; // 1 (Highest: CNBC, WSJ punchy titles) to 4 (Legal/regulator text)

  refreshSeconds: number;
  timeoutMs: number;
}

export interface NewsSourceHealth {
  sourceId: string;
  status: 'active' | 'degraded' | 'disabled';
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  consecutiveFailures: number;
  latencyMs: number;
  errorReason?: string;
}

export type WorkstationArticleType = 'broad' | 'crypto';

export interface WorkstationNewsArticle {
  id: string;
  symbol: string;
  headline: string;
  source: string;
  url: string;
  publishedAt: number;
  summary?: string;
  imageUrl?: string;
  articleType: WorkstationArticleType;
  // Broad / Equity fields
  importance?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  direction?: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  category?: string;
  primaryAuthority?: string;
  // Crypto fields
  primaryAsset?: string;
  primaryAssetChange?: number | null;
  sentiment?: 'bullish' | 'bearish' | 'neutral';
  sentimentScore?: number;
  clusterSize?: number;
  relatedAssets?: string[];
  sources?: Array<{
    source: string;
    url: string;
    publishedAt: number;
  }>;
}

export interface WorkstationSymbolInfo {
  symbol: string;
  cleanSymbol: string;
  label: string;
  assetType: 'crypto' | 'broad';
  articleCount: number;
  change24h?: number | null;
}

export interface WorkstationNewsResponse {
  articles: WorkstationNewsArticle[];
  broadStories?: WorkstationNewsArticle[];
  cryptoStories?: WorkstationNewsArticle[];
  symbolsInfo?: WorkstationSymbolInfo[];
  unavailableSymbols: string[];
}
