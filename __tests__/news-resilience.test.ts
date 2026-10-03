import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as redisCache from '../lib/news/storage/redis-cache.ts';
import * as tursoStore from '../lib/news/storage/turso-store.ts';
import * as aggregator from '../lib/news/aggregator.ts';
import { getMarketStories } from '../lib/news/service.ts';
import { NvidiaNimProvider } from '../lib/news/ai/nvidia-nim.ts';
import {
  recordSourceFailure,
  recordSourceSuccess,
  shouldSkipSource,
  getSourceHealth,
} from '../lib/news/source-health.ts';
import type { MarketStory } from '../lib/news/types.ts';

const mockStory: MarketStory = {
  id: 'story_test_resilience',
  headline: 'Resilience Test Headline for Production Verification',
  summary: 'Verified market story used for stress and fault tolerance testing.',
  status: 'STABLE',
  category: 'MONETARY_POLICY',
  importance: 'HIGH',
  confidence: 0.9,
  primaryAuthority: 'Federal Reserve',
  tickers: ['SPY', 'QQQ'],
  macroAssets: ['TLT'],
  direction: 'BULLISH',
  impactSummary: 'Testing policy transmission under fault tolerance.',
  firstReportedAt: Date.now() - 3600000,
  lastUpdatedAt: Date.now() - 600000,
  sourceCount: 2,
  sources: [
    {
      sourceId: 'fed_press',
      name: 'Federal Reserve',
      url: 'https://federalreserve.gov/press',
      tier: 'primary',
      reportedAt: Date.now() - 600000,
    },
  ],
  isAiEnriched: false,
};

describe('News Engine - Production Fault Tolerance & Concurrency', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deduplicates 50 concurrent requests during cold start (single-flight execution)', async () => {
    let aggregationCallCount = 0;

    // Simulate empty cache
    vi.spyOn(redisCache, 'getCachedStories').mockResolvedValue(null);
    vi.spyOn(redisCache, 'setCachedStories').mockResolvedValue();
    vi.spyOn(tursoStore, 'saveStoriesDurable').mockResolvedValue();

    // Mock live aggregation with realistic network latency (50ms)
    vi.spyOn(aggregator, 'collectAndClusterNews').mockImplementation(async () => {
      aggregationCallCount += 1;
      await new Promise((r) => setTimeout(r, 50));
      return [mockStory];
    });

    // Fire 50 simultaneous requests at once
    const promises = Array.from({ length: 50 }, () =>
      getMarketStories({ forceRefresh: true })
    );

    const results = await Promise.all(promises);

    // Every single caller received the valid story
    expect(results.length).toBe(50);
    for (const res of results) {
      expect(res.length).toBeGreaterThan(0);
      expect(res[0].id).toBe('story_test_resilience');
    }

    // Crucial assertion: Despite 50 concurrent callers, the underlying aggregation ran exactly ONCE
    expect(aggregationCallCount).toBe(1);
  });

  it('fails open gracefully when Redis experiences an outage', async () => {
    // Redis throws connection timeout/refusal
    vi.spyOn(redisCache, 'getCachedStories').mockRejectedValue(
      new Error('ECONNREFUSED: Redis cluster unreachable')
    );
    vi.spyOn(redisCache, 'setCachedStories').mockRejectedValue(
      new Error('ECONNREFUSED: Redis cluster unreachable')
    );

    vi.spyOn(aggregator, 'collectAndClusterNews').mockResolvedValue([mockStory]);
    vi.spyOn(tursoStore, 'saveStoriesDurable').mockResolvedValue();

    // Call service during Redis outage
    const stories = await getMarketStories({ forceRefresh: true });

    expect(stories.length).toBe(1);
    expect(stories[0].headline).toContain('Resilience Test Headline');
  });

  it('fails open gracefully to live aggregation when Turso storage experiences an outage', async () => {
    vi.spyOn(redisCache, 'getCachedStories').mockResolvedValue(null);
    vi.spyOn(redisCache, 'setCachedStories').mockResolvedValue();

    // Turso throws HTTP / LibSQL connection error
    vi.spyOn(tursoStore, 'saveStoriesDurable').mockRejectedValue(
      new Error('LibSQL connection failed: 503 Service Unavailable')
    );
    vi.spyOn(tursoStore, 'getStoriesDurable').mockRejectedValue(
      new Error('LibSQL connection failed: 503 Service Unavailable')
    );

    vi.spyOn(aggregator, 'collectAndClusterNews').mockResolvedValue([mockStory]);

    const stories = await getMarketStories({ forceRefresh: true });

    expect(stories.length).toBe(1);
    expect(stories[0].id).toBe('story_test_resilience');
  });

  it('circuit breaker isolates hanging or slow RSS providers across cycles', () => {
    const hungFeedId = 'test_hanging_provider';

    // Verify initially active
    expect(shouldSkipSource(hungFeedId)).toBe(false);

    // Simulate 5 consecutive connection timeout failures (e.g. 8s timeout elapsed 5 times)
    for (let i = 1; i <= 5; i++) {
      recordSourceFailure(hungFeedId, new Error('ETIMEDOUT: Server hung on TLS handshake'));
      const health = getSourceHealth(hungFeedId);
      expect(health.consecutiveFailures).toBe(i);
    }

    const disabledHealth = getSourceHealth(hungFeedId);
    expect(disabledHealth.status).toBe('disabled');
    expect(disabledHealth.errorReason).toContain('ETIMEDOUT');

    // Feeds marked disabled are skipped to prevent blocking the pipeline
    expect(shouldSkipSource(hungFeedId)).toBe(true);

    // After recovery and success, circuit breaker resets to active
    recordSourceSuccess(hungFeedId, 250);
    const recoveredHealth = getSourceHealth(hungFeedId);
    expect(recoveredHealth.status).toBe('active');
    expect(recoveredHealth.consecutiveFailures).toBe(0);
    expect(shouldSkipSource(hungFeedId)).toBe(false);
  });

  it('deduplicates 100 concurrent requests without thread starvation or thundering herd', async () => {
    let liveFetchCount = 0;

    vi.spyOn(redisCache, 'getCachedStories').mockResolvedValue(null);
    vi.spyOn(redisCache, 'setCachedStories').mockResolvedValue();
    vi.spyOn(tursoStore, 'saveStoriesDurable').mockResolvedValue();

    vi.spyOn(aggregator, 'collectAndClusterNews').mockImplementation(async () => {
      liveFetchCount += 1;
      await new Promise((r) => setTimeout(r, 40));
      return [mockStory];
    });

    // Fire 100 simultaneous requests at once
    const promises = Array.from({ length: 100 }, () =>
      getMarketStories({ forceRefresh: true })
    );

    const results = await Promise.all(promises);

    expect(results.length).toBe(100);
    for (const res of results) {
      expect(res.length).toBe(1);
      expect(res[0].id).toBe('story_test_resilience');
    }

    expect(liveFetchCount).toBe(1);
  });

  it('handles NIM rate limiting (HTTP 429) gracefully without throwing or crashing the pipeline', async () => {
    const originalKey = process.env.NEWS_AI_API_KEY;
    process.env.NEWS_AI_API_KEY = 'test-mock-key';

    try {
      const provider = new NvidiaNimProvider();

      // Mock fetch returning HTTP 429 Too Many Requests
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({ error: { message: 'Rate limit exceeded: 40 RPM limit reached', code: 429 } }),
          {
            status: 429,
            statusText: 'Too Many Requests',
            headers: { 'Content-Type': 'application/json' },
          }
        )
      );

      const results = await provider.enrichStories([
        {
          storyId: 'story-rate-limit-test',
          headline: 'Major Semiconductor Firm Expands Foundry',
          summary: 'Capacity expansion announced today amid high enterprise demand.',
          primaryAuthority: 'Reuters',
        },
      ]);

      // System fails open: returns empty map, allowing caller to retain deterministic baseline
      expect(results.size).toBe(0);
    } finally {
      process.env.NEWS_AI_API_KEY = originalKey;
    }
  });

  it('aborts an AI provider hanging indefinitely and yields un-enriched stories cleanly', async () => {
    const originalKey = process.env.NEWS_AI_API_KEY;
    const originalTimeout = process.env.NEWS_AI_TIMEOUT_MS;

    process.env.NEWS_AI_API_KEY = 'test-mock-key';
    process.env.NEWS_AI_TIMEOUT_MS = '80'; // 80ms fast timeout for test

    try {
      const provider = new NvidiaNimProvider();

      // Mock fetch that hangs indefinitely until signal fires
      vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
        return new Promise((_, reject) => {
          const sig = init?.signal as AbortSignal | undefined;
          if (sig) {
            sig.addEventListener('abort', () => {
              reject(new DOMException('The operation was aborted.', 'AbortError'));
            });
          }
        });
      });

      const startTime = Date.now();
      const results = await provider.enrichStories([
        {
          storyId: 'story-hung-provider',
          headline: 'Hanging Provider Test Headline',
          summary: 'Testing that hung connections are terminated by the timeout signal',
          primaryAuthority: 'Bloomberg',
        },
      ]);

      const elapsed = Date.now() - startTime;
      expect(elapsed).toBeLessThan(1000);
      expect(results.size).toBe(0);
    } finally {
      process.env.NEWS_AI_API_KEY = originalKey;
      process.env.NEWS_AI_TIMEOUT_MS = originalTimeout;
    }
  });
});
