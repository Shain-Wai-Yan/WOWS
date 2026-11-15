import type { MarketStory } from '../../lib/news/types.ts';

export const storedStory: MarketStory = {
  id: 'stored-story', headline: 'Federal Reserve announces policy decision for financial markets',
  summary: 'A stored report about monetary policy.', status: 'STABLE',
  category: 'MONETARY_POLICY', importance: 'HIGH', confidence: 0.9,
  primaryAuthority: 'Federal Reserve', tickers: ['SPY'], macroAssets: ['TLT'],
  direction: 'NEUTRAL', impactSummary: 'Policy update',
  firstReportedAt: 1700000000000, lastUpdatedAt: 1700000000000,
  sourceCount: 1, sources: [{ sourceId: 'fed', name: 'Federal Reserve', url: 'https://example.test/news', tier: 'primary', reportedAt: 1700000000000 }],
  isAiEnriched: false,
};
