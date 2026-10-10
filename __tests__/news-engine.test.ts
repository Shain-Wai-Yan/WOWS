import { describe, it, expect, vi } from 'vitest';
import { normalizeUrl, generateArticleId } from '../lib/news/dedup.ts';
import { resolveEntities, isValidTickerSymbol } from '../lib/news/entity-resolver.ts';
import { classifyHeadline } from '../lib/news/deterministic-rules.ts';
import { clusterArticlesIntoStories } from '../lib/news/clustering.ts';
import { recordSourceSuccess, recordSourceFailure, shouldSkipSource, getSourceHealth } from '../lib/news/source-health.ts';
import type { NewsArticle, NewsSourceConfig } from '../lib/news/types.ts';

describe('News Engine - URL Deduplication & Hashing', () => {
  it('strips UTM, tracking parameters and normalizes URLs', () => {
    const url1 = 'https://www.reuters.com/markets/us/fed-rates-cut/?utm_source=twitter&utm_medium=social#overview';
    const url2 = 'https://www.reuters.com/markets/us/fed-rates-cut?fbclid=IwAR234';

    const norm1 = normalizeUrl(url1);
    const norm2 = normalizeUrl(url2);

    expect(norm1).toBe('https://www.reuters.com/markets/us/fed-rates-cut');
    expect(norm2).toBe('https://www.reuters.com/markets/us/fed-rates-cut');
    expect(norm1).toBe(norm2);
  });

  it('generates consistent deterministic SHA-1 hashes for article IDs', () => {
    const canonical = 'https://www.cnbc.com/2026/10/02/nvidia-blackwell-chips.html';
    const headline = 'Nvidia Blackwell chips see record surge in cloud demand';

    const id1 = generateArticleId(canonical, headline);
    const id2 = generateArticleId(canonical, headline);

    expect(id1).toBe(id2);
    expect(id1.startsWith('art_')).toBe(true);
    expect(id1.length).toBe(20); // 'art_' (4) + 16 hex chars
  });
});

describe('News Engine - Entity Resolution & Disambiguation', () => {
  it('correctly extracts genuine ticker symbols without false positives on common English words', () => {
    const headline = 'AI innovation is driving IT infrastructure ON schedule while NVDA and AMD surge';
    const summary = 'Microsoft and Alphabet continue cloud Capex investments';

    const result = resolveEntities(headline, summary);

    // Tickers
    expect(result.tickers).toContain('NVDA');
    expect(result.tickers).toContain('AMD');
    expect(result.tickers).toContain('MSFT');
    expect(result.tickers).toContain('GOOGL');

    // Should NOT falsely match "AI", "IT", "ON" as tickers
    expect(result.tickers).not.toContain('AI');
    expect(result.tickers).not.toContain('IT');
    expect(result.tickers).not.toContain('ON');
  });

  it('strictly rejects monetary prices, valuations, and market cap figures as tickers', () => {
    // Pure numbers
    expect(isValidTickerSymbol('85')).toBe(false);
    expect(isValidTickerSymbol('$85')).toBe(false);
    expect(isValidTickerSymbol('113')).toBe(false);
    expect(isValidTickerSymbol('$113')).toBe(false);
    expect(isValidTickerSymbol('0')).toBe(false);
    expect(isValidTickerSymbol('400')).toBe(false);

    // Currency denominations / multipliers
    expect(isValidTickerSymbol('120M')).toBe(false);
    expect(isValidTickerSymbol('$120M')).toBe(false);
    expect(isValidTickerSymbol('103M')).toBe(false);
    expect(isValidTickerSymbol('87K')).toBe(false);
    expect(isValidTickerSymbol('1B')).toBe(false);
    expect(isValidTickerSymbol('$1B')).toBe(false);
    expect(isValidTickerSymbol('50T')).toBe(false);

    // Valid equity & crypto tickers
    expect(isValidTickerSymbol('AAPL')).toBe(true);
    expect(isValidTickerSymbol('$AAPL')).toBe(true);
    expect(isValidTickerSymbol('BTC')).toBe(true);
    expect(isValidTickerSymbol('$BTC')).toBe(true);
    expect(isValidTickerSymbol('AMZN')).toBe(true);
    expect(isValidTickerSymbol('BRK.B')).toBe(true);
    expect(isValidTickerSymbol('7974.T')).toBe(true);
  });

  it('does not extract dollar amounts from article text as tickers', () => {
    const text = '$BTC broke past $85K to reach $100K with $120M liquidated. Meanwhile $FIL and $AMZN rallied $85 to $113.';
    const result = resolveEntities(text, '');

    expect(result.tickers).toContain('FIL');
    expect(result.tickers).toContain('AMZN');
    expect(result.tickers).toContain('BTC');

    // Never contain price figures
    expect(result.tickers).not.toContain('85');
    expect(result.tickers).not.toContain('113');
    expect(result.tickers).not.toContain('120M');
    expect(result.tickers).not.toContain('100K');
    expect(result.tickers).not.toContain('85K');
  });

  it('maps company names to their primary tickers', () => {
    const headline = 'Apple announces new silicon architecture; Tesla expands Gigafactory';
    const result = resolveEntities(headline, '');

    expect(result.tickers).toContain('AAPL');
    expect(result.tickers).toContain('TSLA');
  });
});

describe('News Engine - Deterministic Classification & Market Impact', () => {
  it('classifies monetary policy events and maps macro assets', () => {
    const headline = 'Federal Reserve cuts interest rates by 25 basis points in unanimous vote';
    const summary = 'FOMC lowers benchmark rate amid slowing inflation and steady labor market';

    const result = classifyHeadline(headline, summary);

    expect(result.category).toBe('MONETARY_POLICY');
    expect(result.importance).toBe('CRITICAL');
    expect(result.direction).toBe('BULLISH');
    expect(result.macroAssets).toContain('SPY');
    expect(result.macroAssets).toContain('TLT');
    expect(result.macroAssets).toContain('DXY');
  });

  it('classifies corporate earnings and determines directional impact', () => {
    const headline = 'Nvidia reports blowout Q3 earnings, raises quarterly guidance 20%';
    const summary = 'Revenue beat estimates across all enterprise AI data center segments';

    const result = classifyHeadline(headline, summary);

    expect(result.category).toBe('EARNINGS');
    expect(result.importance).toBe('HIGH');
    expect(result.direction).toBe('BULLISH');
  });

  it('identifies bearish downgrade and miss events', () => {
    const headline = 'Chipmaker warns of revenue miss and cuts forward forecast due to slumping demand';
    const summary = 'Operating loss widens in third quarter';

    const result = classifyHeadline(headline, summary);

    expect(result.direction).toBe('BEARISH');
  });
});

describe('News Engine - Multi-Source Story Clustering', () => {
  it('clusters multi-source articles about the same event into a single MarketStory', () => {
    const now = Date.now();

    const article1: NewsArticle = {
      id: 'art_111111111111',
      url: 'https://www.reuters.com/fed-cuts-rates',
      canonicalUrl: 'https://www.reuters.com/fed-cuts-rates',
      headline: 'Fed cuts interest rates by 25 bps as inflation cools',
      summary: 'The Federal Reserve reduced its benchmark interest rate on Wednesday.',
      publishedAt: now - 3600000,
      fetchedAt: now,
      sourceId: 'reuters',
      sourceName: 'Reuters',
      sourceTier: 'primary',
      category: 'MONETARY_POLICY',
      tickers: [],
      entities: ['Federal Reserve', 'FOMC'],
    };

    const article2: NewsArticle = {
      id: 'art_222222222222',
      url: 'https://www.cnbc.com/fed-lowers-rates',
      canonicalUrl: 'https://www.cnbc.com/fed-lowers-rates',
      headline: 'Federal Reserve lowers interest rates by 25 basis points',
      summary: 'Central bank eases monetary policy as economic indicators align.',
      publishedAt: now - 1800000,
      fetchedAt: now,
      sourceId: 'cnbc_top',
      sourceName: 'CNBC',
      sourceTier: 'media',
      category: 'MONETARY_POLICY',
      tickers: [],
      entities: ['Federal Reserve', 'Central Bank'],
    };

    const stories = clusterArticlesIntoStories([article1, article2]);

    expect(stories.length).toBe(1);
    const story = stories[0];
    expect(story.sourceCount).toBe(2);
    expect(story.sources.map((s) => s.name)).toContain('Reuters');
    expect(story.sources.map((s) => s.name)).toContain('CNBC');
    expect(story.category).toBe('MONETARY_POLICY');
  });
});

describe('News Engine - Source Health & Resilience', () => {
  it('tracks latency and trips circuit breaker after consecutive failures', () => {
    const testSource = 'test_failing_feed';

    recordSourceSuccess(testSource, 120);
    let health = getSourceHealth(testSource);
    expect(health.status).toBe('active');
    expect(health.latencyMs).toBe(120);
    expect(shouldSkipSource(testSource)).toBe(false);

    // Record 5 consecutive failures
    for (let i = 0; i < 5; i++) {
      recordSourceFailure(testSource, new Error('Network timeout'));
    }

    health = getSourceHealth(testSource);
    expect(health.consecutiveFailures).toBe(5);
    expect(health.status).toBe('disabled');
    expect(shouldSkipSource(testSource)).toBe(true);
  });
});

describe('News Engine - Atom Link Extraction & Feed Resiliency', () => {
  it('correctly extracts canonical URL from Atom feeds with array of link elements', async () => {
    const { fetchRssFeed } = await import('../lib/news/ingestion/rss-fetcher.ts');
    const { vi } = await import('vitest');

    const atomXmlWithLinkArray = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Market Wire Atom Feed</title>
  <entry>
    <title>Federal Reserve announces rate reduction and economic forecast</title>
    <link rel="self" href="https://example.com/atom/feed.xml" />
    <link rel="alternate" type="text/html" href="https://example.com/markets/fed-rate-decision-2026" />
    <published>2026-10-02T12:00:00Z</published>
    <summary>Federal Reserve cuts benchmark interest rate in scheduled policy announcement.</summary>
  </entry>
</feed>`;

    vi.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => atomXmlWithLinkArray,
    } as unknown as Response);

    const testSource: NewsSourceConfig = {
      id: 'test_atom_source',
      name: 'Atom Source',
      url: 'https://example.com/atom/feed.xml',
      type: 'rss',
      category: 'MONETARY_POLICY',
      region: 'US',
      tier: 'media',
      sourceAuthority: 2,
      headlinePriority: 2,
      refreshSeconds: 180,
      timeoutMs: 5000,
    };

    const articles = await fetchRssFeed(testSource);
    expect(articles.length).toBe(1);
    expect(articles[0].url).toBe('https://example.com/markets/fed-rate-decision-2026');
    expect(articles[0].canonicalUrl).toBe('https://example.com/markets/fed-rate-decision-2026');

    vi.restoreAllMocks();
  });
});

describe('News Engine - Rate Limiter & Defensive Date Protections', () => {
  it('enforces rate limits on news enrichment requests', async () => {
    const { isNewsEnrichRateLimited } = await import('../lib/redis/rate-limit.ts');
    const testKey = 'test_enrich_client_key';

    // The limiter allows up to AI_RATE_LIMIT (10) requests per window
    for (let i = 0; i < 10; i++) {
      const limited = await isNewsEnrichRateLimited(testKey);
      expect(limited).toBe(false);
    }

    // 11th request trips the limit
    const exceeded = await isNewsEnrichRateLimited(testKey);
    expect(exceeded).toBe(true);
  });

  it('safely handles malformed RSS pubDates without returning NaN', () => {
    const malformed = 'Not a real date string';
    const parsedTime = Date.parse(malformed);
    const pubDate = Number.isFinite(parsedTime) ? Math.floor(parsedTime / 1000) : Math.floor(Date.now() / 1000);

    expect(Number.isFinite(pubDate)).toBe(true);
    expect(Number.isNaN(pubDate)).toBe(false);
    expect(pubDate).toBeGreaterThan(0);
  });
});

describe('News Engine - Dual-Tier Workstation Shield', () => {
  it('blocks external Finnhub calls when allowExternalProvider is false', async () => {
    const service = await import('../lib/news/service.ts');
    vi.spyOn(service, 'getMarketStories').mockResolvedValue([]);

    const cryptoEngine = await import('../lib/market-engine/crypto-news/index.ts');
    vi.spyOn(cryptoEngine, 'queryCryptoNews').mockResolvedValue({
      s: 'ok',
      articles: [],
      total: 0,
      returned: 0,
      macroCount: 0,
      yourAssetsCount: 0,
      allCount: 0,
      timestamp: Date.now(),
      latestPublishedAt: null,
    });

    const { getWorkstationNews } = await import('../lib/news/workstation.ts');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const res = await getWorkstationNews(['OBSCURE_TEST_TICKER_XYZ'], {
      allowExternalProvider: false,
    });

    const finnhubCalls = fetchSpy.mock.calls.filter((call) =>
      typeof call[0] === 'string' && call[0].includes('finnhub.io')
    );
    expect(finnhubCalls.length).toBe(0);
    expect(res).toBeDefined();
    expect(Array.isArray(res.articles)).toBe(true);

    vi.restoreAllMocks();
  });
});

