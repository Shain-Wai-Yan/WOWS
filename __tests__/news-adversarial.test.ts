import { describe, it, expect, vi, afterEach } from 'vitest';
import { clusterArticlesIntoStories } from '../lib/news/clustering.ts';
import { isMeaningfulHeadline } from '../lib/news/html-decode.ts';
import { fetchYahooStockNews } from '../lib/news/ingestion/yahoo-news.ts';
import { fetchRssFeed } from '../lib/news/ingestion/rss-fetcher.ts';
import { GET as getNewsRoute } from '../app/api/news/route.ts';
import { NextRequest } from 'next/server';
import type { NewsArticle, NewsSourceConfig } from '../lib/news/types.ts';

describe('News Engine - Adversarial Clustering: False Merge Prevention', () => {
  it('keeps 5 distinct events for the same company (NVDA) strictly separated', () => {
    const now = Date.now();

    const articles: NewsArticle[] = [
      {
        id: 'art_nvda_gpu',
        url: 'https://example.com/nvda-gpu',
        canonicalUrl: 'https://example.com/nvda-gpu',
        headline: 'NVIDIA launches new GPU for AI datacenters',
        summary: 'Hardware architecture launch expands compute capacity.',
        publishedAt: now - 3600000,
        fetchedAt: now,
        sourceId: 'tech_wire',
        sourceName: 'TechWire',
        sourceTier: 'specialized',
        category: 'TECH_INNOVATION',
        tickers: ['NVDA'],
        entities: ['Nvidia'],
      },
      {
        id: 'art_nvda_probe',
        url: 'https://example.com/nvda-probe',
        canonicalUrl: 'https://example.com/nvda-probe',
        headline: 'NVIDIA faces antitrust investigation by regulatory authorities',
        summary: 'Regulators open antitrust probe into sales practices and bundling.',
        publishedAt: now - 3500000,
        fetchedAt: now,
        sourceId: 'legal_wire',
        sourceName: 'LegalWire',
        sourceTier: 'media',
        category: 'REGULATORY',
        tickers: ['NVDA'],
        entities: ['Nvidia'],
      },
      {
        id: 'art_nvda_insider',
        url: 'https://example.com/nvda-insider',
        canonicalUrl: 'https://example.com/nvda-insider',
        headline: 'NVIDIA CEO sells shares under scheduled trading plan',
        summary: 'Executive transaction executed under Rule 10b5-1 schedule.',
        publishedAt: now - 3400000,
        fetchedAt: now,
        sourceId: 'sec_filings',
        sourceName: 'SEC Wire',
        sourceTier: 'primary',
        category: 'MARKET_ACTION',
        tickers: ['NVDA'],
        entities: ['Nvidia', 'Jensen Huang'],
      },
      {
        id: 'art_nvda_earnings',
        url: 'https://example.com/nvda-earnings',
        canonicalUrl: 'https://example.com/nvda-earnings',
        headline: 'NVIDIA reports quarterly earnings, beating revenue expectations',
        summary: 'Quarterly financial disclosure shows strong profit and raised guidance.',
        publishedAt: now - 3300000,
        fetchedAt: now,
        sourceId: 'earnings_wire',
        sourceName: 'EarningsWire',
        sourceTier: 'media',
        category: 'EARNINGS',
        tickers: ['NVDA'],
        entities: ['Nvidia'],
      },
      {
        id: 'art_nvda_partner',
        url: 'https://example.com/nvda-partner',
        canonicalUrl: 'https://example.com/nvda-partner',
        headline: 'NVIDIA partners with OpenAI on infrastructure deployment',
        summary: 'Strategic cloud alliance announced for next-stage supercomputing.',
        publishedAt: now - 3200000,
        fetchedAt: now,
        sourceId: 'cloud_wire',
        sourceName: 'CloudWire',
        sourceTier: 'media',
        category: 'TECH_INNOVATION',
        tickers: ['NVDA'],
        entities: ['Nvidia', 'OpenAI'],
      },
    ];

    const stories = clusterArticlesIntoStories(articles);

    // CRITICAL ADVERSARIAL ASSERTION:
    // Despite sharing NVDA and Nvidia, ALL 5 stories represent fundamentally different
    // events and MUST NOT be collapsed into each other!
    expect(stories.length).toBe(5);

    const categories = stories.map((s) => s.category);
    expect(categories).toContain('TECH_INNOVATION');
    expect(categories).toContain('REGULATORY');
    expect(categories).toContain('EARNINGS');

    // Verify GPU launch and OpenAI partnership remain separate despite both being TECH_INNOVATION
    const techStories = stories.filter((s) => s.category === 'TECH_INNOVATION');
    expect(techStories.length).toBe(2);
    expect(techStories.some((s) => s.headline.includes('GPU'))).toBe(true);
    expect(techStories.some((s) => s.headline.includes('OpenAI'))).toBe(true);
  });
});

describe('News Engine - Adversarial Clustering: False Split Prevention', () => {
  it('correctly merges articles describing the same event with different vocabulary', () => {
    const now = Date.now();

    const article1: NewsArticle = {
      id: 'art_blackwell_1',
      url: 'https://reuters.com/nvda-blackwell',
      canonicalUrl: 'https://reuters.com/nvda-blackwell',
      headline: 'Nvidia unveils next-generation Blackwell accelerator',
      summary: 'New enterprise compute architecture launched for cloud data centers.',
      publishedAt: now - 1800000,
      fetchedAt: now,
      sourceId: 'reuters',
      sourceName: 'Reuters',
      sourceTier: 'primary',
      category: 'TECH_INNOVATION',
      tickers: ['NVDA'],
      entities: ['Nvidia'],
    };

    const article2: NewsArticle = {
      id: 'art_blackwell_2',
      url: 'https://bloomberg.com/chipmaker-blackwell',
      canonicalUrl: 'https://bloomberg.com/chipmaker-blackwell',
      headline: 'Chipmaker introduces Blackwell architecture for AI data centers',
      summary: 'Next-stage accelerator compute platform unveiled at global conference.',
      publishedAt: now - 1200000,
      fetchedAt: now,
      sourceId: 'bloomberg',
      sourceName: 'Bloomberg',
      sourceTier: 'media',
      category: 'TECH_INNOVATION',
      tickers: ['NVDA'],
      entities: ['Nvidia'],
    };

    const stories = clusterArticlesIntoStories([article1, article2]);

    expect(stories.length).toBe(1);
    expect(stories[0].sourceCount).toBe(2);
    expect(stories[0].headline).toContain('Blackwell');
  });

  it('correctly merges monetary policy coverage with different wording', () => {
    const now = Date.now();

    const article1: NewsArticle = {
      id: 'art_fed_1',
      url: 'https://cnbc.com/fed-cut',
      canonicalUrl: 'https://cnbc.com/fed-cut',
      headline: 'Federal Reserve cuts interest rates by 25 bps as inflation cools',
      summary: 'Central bank eases monetary policy in scheduled decision.',
      publishedAt: now - 2000000,
      fetchedAt: now,
      sourceId: 'cnbc',
      sourceName: 'CNBC',
      sourceTier: 'media',
      category: 'MONETARY_POLICY',
      tickers: [],
      entities: ['Federal Reserve', 'FOMC'],
    };

    const article2: NewsArticle = {
      id: 'art_fed_2',
      url: 'https://wsj.com/powell-easing',
      canonicalUrl: 'https://wsj.com/powell-easing',
      headline: 'Powell lowers borrowing costs in scheduled monetary policy announcement',
      summary: 'Federal Reserve trims benchmark rate by 25 basis points amid economic shift.',
      publishedAt: now - 1500000,
      fetchedAt: now,
      sourceId: 'wsj',
      sourceName: 'Wall Street Journal',
      sourceTier: 'media',
      category: 'MONETARY_POLICY',
      tickers: [],
      entities: ['Federal Reserve', 'Jerome Powell'],
    };

    const stories = clusterArticlesIntoStories([article1, article2]);

    expect(stories.length).toBe(1);
    expect(stories[0].sourceCount).toBe(2);
    expect(stories[0].category).toBe('MONETARY_POLICY');
  });
});

describe('News Engine - Yahoo Quote Fallback Protection', () => {
  it('returns empty array when search returns quotes for completely unrelated symbols', async () => {
    // Mock Yahoo search returning Apple when an obscure unlisted ticker was queried
    const mockYahooResponse = {
      quotes: [
        {
          symbol: 'AAPL',
          longname: 'Apple Inc.',
          shortname: 'Apple',
        },
      ],
      news: [
        {
          uuid: 'news_aapl_1',
          title: 'Apple introduces new iPhone line in Cupertino',
          publisher: 'Reuters',
          link: 'https://example.com/apple',
          providerPublishTime: Math.floor(Date.now() / 1000),
          relatedTickers: ['AAPL'],
        },
      ],
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockYahooResponse,
    } as unknown as Response);

    // Query an obscure ticker that has no match on Yahoo
    const stories = await fetchYahooStockNews('UNLISTED_OBSCURE_XYZ_999');

    // MUST return empty array and NOT match Apple news under the obscure ticker!
    expect(stories).toEqual([]);

    vi.restoreAllMocks();
  });

  it('rejects generic financial terms (price target, block trade) for ambiguous company names like Target and Block', async () => {
    // 1. Test Target Corporation vs "price target"
    const mockTargetResponse = {
      quotes: [
        {
          symbol: 'TGT',
          longname: 'Target Corporation',
          shortname: 'Target',
        },
      ],
      news: [
        {
          uuid: 'news_tgt_false',
          title: 'Nvidia price target raised to $150 by Morgan Stanley analysts',
          publisher: 'Reuters',
          link: 'https://example.com/nvda-target',
          providerPublishTime: Math.floor(Date.now() / 1000),
          relatedTickers: ['NVDA'],
        },
        {
          uuid: 'news_tgt_true',
          title: 'Target Corp beats quarterly sales expectations on strong retail demand',
          publisher: 'CNBC',
          link: 'https://example.com/target-beats',
          providerPublishTime: Math.floor(Date.now() / 1000),
          relatedTickers: ['TGT'],
        },
      ],
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockTargetResponse,
    } as unknown as Response);

    const targetStories = await fetchYahooStockNews('TGT');
    // Must reject the Nvidia price target headline and accept only the true Target Corp headline
    expect(targetStories.length).toBe(1);
    expect(targetStories[0].headline).toContain('Target Corp');
    expect(targetStories[0].headline).not.toContain('Nvidia price target');

    vi.restoreAllMocks();

    // 2. Test Block Inc vs "block trade"
    const mockBlockResponse = {
      quotes: [
        {
          symbol: 'SQ',
          longname: 'Block, Inc.',
          shortname: 'Block',
        },
      ],
      news: [
        {
          uuid: 'news_sq_false',
          title: 'Crude oil sees massive block trade executed after OPEC meeting',
          publisher: 'Bloomberg',
          link: 'https://example.com/oil-block',
          providerPublishTime: Math.floor(Date.now() / 1000),
          relatedTickers: ['USO'],
        },
        {
          uuid: 'news_sq_true',
          title: 'Block Inc expands Bitcoin payment capabilities across Cash App ecosystem',
          publisher: 'Reuters',
          link: 'https://example.com/block-cashapp',
          providerPublishTime: Math.floor(Date.now() / 1000),
          relatedTickers: ['SQ'],
        },
      ],
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockBlockResponse,
    } as unknown as Response);

    const blockStories = await fetchYahooStockNews('SQ');
    // Must reject the crude oil block trade headline and accept only Block Inc
    expect(blockStories.length).toBe(1);
    expect(blockStories[0].headline).toContain('Block Inc');
    expect(blockStories[0].headline).not.toContain('block trade');

    vi.restoreAllMocks();
  });
});

describe('News Engine - API Offset & Pagination Bounds', () => {
  it('safely handles NaN offset by defaulting to 0', async () => {
    const req = new NextRequest('http://localhost:3000/api/news?offset=abc&limit=10');
    const res = await getNewsRoute(req);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.offset).toBe(0);
    expect(Array.isArray(json.articles)).toBe(true);
  }, 30000);

  it('safely handles negative offset by clamping to 0', async () => {
    const req = new NextRequest('http://localhost:3000/api/news?offset=-50&limit=10');
    const res = await getNewsRoute(req);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.offset).toBe(0);
  }, 30000);

  it('safely clamps absurdly huge offset without throwing or hanging', async () => {
    const req = new NextRequest('http://localhost:3000/api/news?offset=999999999999999&limit=10');
    const res = await getNewsRoute(req);

    expect(res.status).toBe(200);
    const json = await res.json();
    // Clamped to MAX_OFFSET (10,000)
    expect(json.offset).toBe(10000);
    expect(json.articles).toEqual([]);
    expect(json.hasMore).toBe(false);
  }, 30000);
});

describe('News Engine - Substantive Headline Filter', () => {
  it('retains legitimate short breaking market headlines', () => {
    expect(isMeaningfulHeadline('Fed cuts rates')).toBe(true);
    expect(isMeaningfulHeadline('Oil surges 10%')).toBe(true);
    expect(isMeaningfulHeadline('CPI rises 0.4%')).toBe(true);
    expect(isMeaningfulHeadline('Apple drops 5%')).toBe(true);
    expect(isMeaningfulHeadline('SEC sues Kraken')).toBe(true);
  });

  it('strictly rejects single-word stubs, fillers, and generic noise', () => {
    expect(isMeaningfulHeadline('Oil')).toBe(false);
    expect(isMeaningfulHeadline('Update')).toBe(false);
    expect(isMeaningfulHeadline('Breaking')).toBe(false);
    expect(isMeaningfulHeadline('Markets')).toBe(false);
    expect(isMeaningfulHeadline('Watch')).toBe(false);
    expect(isMeaningfulHeadline("Here's the latest")).toBe(false);
    expect(isMeaningfulHeadline('Live updates:')).toBe(false);
    expect(isMeaningfulHeadline('')).toBe(false);
    expect(isMeaningfulHeadline(null)).toBe(false);
  });
});

describe('News Engine - SEC Press Release Configuration & Resilience', () => {
  const originalSecUserAgent = process.env.SEC_USER_AGENT;

  afterEach(() => {
    process.env.SEC_USER_AGENT = originalSecUserAgent;
    vi.restoreAllMocks();
  });

  it('uses configured SEC_USER_AGENT header when fetching sec.gov feeds', async () => {
    process.env.SEC_USER_AGENT = 'WOWSTerminal/1.0 (audit-test@wows.finance)';

    let capturedHeaders: Record<string, string> | undefined = undefined;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      capturedHeaders = init?.headers as Record<string, string> | undefined;
      return {
        ok: true,
        status: 200,
        text: async () => `<?xml version="1.0"?><rss><channel><title>SEC</title></channel></rss>`,
      } as unknown as Response;
    });

    const secSource: NewsSourceConfig = {
      id: 'sec-press',
      name: 'SEC Press Releases',
      url: 'https://www.sec.gov/news/pressreleases.rss',
      type: 'rss',
      category: 'REGULATORY',
      region: 'US',
      tier: 'primary',
      sourceAuthority: 1,
      headlinePriority: 3,
      refreshSeconds: 180,
      timeoutMs: 8000,
    };

    await fetchRssFeed(secSource);

    expect(capturedHeaders).toBeDefined();
    expect(capturedHeaders?.['User-Agent']).toBe('WOWSTerminal/1.0 (audit-test@wows.finance)');
  });

  it('fails open without throwing when SEC endpoint returns HTTP 403 Forbidden', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
    } as unknown as Response);

    const secSource: NewsSourceConfig = {
      id: 'sec-press-403',
      name: 'SEC Press Releases',
      url: 'https://www.sec.gov/news/pressreleases.rss',
      type: 'rss',
      category: 'REGULATORY',
      region: 'US',
      tier: 'primary',
      sourceAuthority: 1,
      headlinePriority: 3,
      refreshSeconds: 180,
      timeoutMs: 8000,
    };

    // Should not throw, should return empty array safely
    const articles = await fetchRssFeed(secSource);
    expect(articles).toEqual([]);
  });
});
