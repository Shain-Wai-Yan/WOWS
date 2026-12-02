import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { NewsArticle } from '../lib/news/types.ts';

const tempDirs: string[] = [];

function createTempDbUrl(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'wows-phase1-test-'));
  tempDirs.push(dir);
  return `file:${path.join(dir, 'test.db')}`;
}

afterEach(() => {
  vi.doUnmock('@libsql/client');
  vi.doUnmock('../lib/redis/client.ts');
  vi.doUnmock('../lib/market-engine/crypto-news/adapters/finnhub-adapter.ts');
  vi.doUnmock('../lib/market-engine/crypto-news/adapters/publisher-feed-adapter.ts');
  vi.doUnmock('../lib/market-engine/crypto-news/clusterer.ts');
  vi.doUnmock('../lib/providers/yahoo-history.ts');
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  while (tempDirs.length) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('Phase 1 Cloud Run load reductions', () => {
  it('detects same-ms equal-length equal-affix updates via content_hash and degrades cleanly without checks table', async () => {
    const dbUrl = createTempDbUrl();
    vi.stubEnv('TURSO_DATABASE_URL', dbUrl);
    vi.stubEnv('NEWS_SNAPSHOT_COMPRESSION_ENABLED', 'false');
    vi.resetModules();

    const fixedNow = 1_796_217_500_000;
    vi.spyOn(Date, 'now').mockReturnValue(fixedNow);

    const store = await import('../lib/news/storage/turso-store.ts');
    const affix = 'X'.repeat(96);

    const payloadV1 = {
      version: 1,
      publishedAt: fixedNow,
      articles: [{ id: 'a1', prefix: affix, title: 'BTC holds steady near 90000A', suffix: affix }],
    };
    const payloadV2 = {
      version: 1,
      publishedAt: fixedNow,
      articles: [{ id: 'a1', prefix: affix, title: 'BTC rallies past zone 95000B', suffix: affix }],
    };
    expect(Buffer.byteLength(JSON.stringify(payloadV1))).toBe(Buffer.byteLength(JSON.stringify(payloadV2)));

    const w1 = await store.writeStoredNewsPayloadWithFingerprint('crypto', payloadV1);
    expect(w1.changed).toBe(true);
    expect(w1.fingerprint).toBeDefined();

    const rSame = await store.readStoredNewsPayloadWithFingerprint('crypto', w1.fingerprint);
    expect(rSame.status).toBe('unchanged');
    expect('payload' in rSame).toBe(false);

    // Same ms + same byte length + identical first/last 96+ chars must NOT collide
    const w2 = await store.writeStoredNewsPayloadWithFingerprint('crypto', payloadV2);
    expect(w2.changed).toBe(true);
    expect(w2.fingerprint).toBeDefined();

    const rChanged = await store.readStoredNewsPayloadWithFingerprint('crypto', w1.fingerprint);
    expect(rChanged.status).toBe('updated');
    if (rChanged.status === 'updated') {
      expect(String(rChanged.payload)).toContain('BTC rallies past zone 95000B');
    }

    const rNewSame = await store.readStoredNewsPayloadWithFingerprint('crypto', w2.fingerprint);
    expect(rNewSame.status).toBe('unchanged');

    // Legacy fallback if news_snapshot_checks does not exist yet
    const { createClient } = await import('@libsql/client');
    const client = createClient({ url: dbUrl });
    await client.execute('DROP TABLE news_snapshot_checks');
    client.close();
    const rLegacy = await store.readStoredNewsPayloadWithFingerprint('crypto', w2.fingerprint);
    expect(rLegacy.status).toBe('updated');
    if (rLegacy.status === 'updated') {
      expect(rLegacy.fingerprint).toBeNull();
      expect(String(rLegacy.payload)).toContain('BTC rallies past zone 95000B');
    }
  });

  it('caches snapshot DDL once per Turso client across repeated writes', async () => {
    const executedSql: string[] = [];
    vi.resetModules();
    vi.stubEnv('TURSO_DATABASE_URL', 'libsql://example.turso.io');
    vi.doMock('@libsql/client', () => ({
      createClient: () => ({
        execute: async (arg: string | { sql: string }) => {
          const sql = typeof arg === 'string' ? arg : arg.sql;
          executedSql.push(sql);
          return { rows: [] };
        },
        transaction: async () => ({
          execute: async () => ({ rows: [] }),
          commit: async () => undefined,
          rollback: async () => undefined,
          close: () => undefined,
        }),
      }),
    }));

    const store = await import('../lib/news/storage/turso-store.ts');
    await store.writeStoredNewsPayload('crypto', { a: 1 });
    await store.writeStoredNewsPayload('latest', [{ id: 's1' }]);

    const snapshotDdls = executedSql.filter((sql) => sql.includes('CREATE TABLE IF NOT EXISTS news_snapshot'));
    expect(snapshotDdls).toHaveLength(2);
  });

  it('skips O(N^2) crypto clustering on warm unchanged runs and re-clusters when inputs change', async () => {
    vi.stubEnv('TURSO_DATABASE_URL', createTempDbUrl());
    vi.resetModules();

    let feedTitle = 'Bitcoin holds support';
    const itemPublishedAt = Date.now() - 60_000;
    const clusterCalls: number[] = [];

    vi.doMock('../lib/redis/client.ts', () => ({ getRedis: () => null }));
    vi.doMock('../lib/market-engine/crypto-news/adapters/finnhub-adapter.ts', () => ({
      fetchFinnhubCryptoNews: async () => [
        {
          id: 'fh-1',
          provider: 'finnhub',
          title: feedTitle,
          summary: 'Steady session across spot venues.',
          url: 'https://example.com/btc-support',
          publishedAt: itemPublishedAt,
          source: 'Finnhub',
        },
      ],
    }));
    vi.doMock('../lib/market-engine/crypto-news/adapters/publisher-feed-adapter.ts', () => ({
      fetchPublisherFeeds: async () => [],
    }));
    vi.doMock('../lib/market-engine/crypto-news/clusterer.ts', async (importOriginal) => {
      const actual = await importOriginal<typeof import('../lib/market-engine/crypto-news/clusterer.ts')>();
      return {
        ...actual,
        deduplicateAndClusterArticles: vi.fn((items) => {
          clusterCalls.push(items.length);
          return actual.deduplicateAndClusterArticles(items);
        }),
      };
    });

    const { refreshCryptoNewsSnapshot } = await import('../lib/market-engine/crypto-news/refresh.ts');

    const run1 = await refreshCryptoNewsSnapshot();
    const run2 = await refreshCryptoNewsSnapshot();
    expect(run1).toEqual({ published: true, count: 1 });
    expect(run2).toEqual({ published: true, count: 1 });
    expect(clusterCalls).toHaveLength(1);

    feedTitle = 'Bitcoin breaks higher on ETF inflows';
    const run3 = await refreshCryptoNewsSnapshot();
    expect(run3).toEqual({ published: true, count: 1 });
    expect(clusterCalls).toHaveLength(2);
  });

  it('shares conditional RSS requests and validators across concurrent cold and warm callers', async () => {
    vi.resetModules();
    vi.stubEnv('NEWS_CONDITIONAL_RSS_SOURCE_IDS', 'coindesk,decrypt');

    const redisStore = new Map<string, unknown>();
    const redisExpire = vi.fn(async (key: string) => (redisStore.has(key) ? 1 : 0));
    const redisSet = vi.fn(async (key: string, val: unknown) => {
      redisStore.set(key, val);
      return 'OK';
    });
    const redisMock = {
      get: vi.fn(async (key: string) => redisStore.get(key) ?? null),
      set: redisSet,
      expire: redisExpire,
    };

    vi.doMock('../lib/redis/client.ts', () => ({ getRedis: () => redisMock }));

    const coindeskXml = `<?xml version="1.0"?><rss><channel><item>
      <title>CoinDesk Live Market Brief Today</title>
      <link>https://www.coindesk.com/markets/brief-1</link>
      <description>Crypto markets update.</description>
      <pubDate>Wed, 02 Dec 2026 12:00:00 GMT</pubDate>
    </item></channel></rss>`;

    const decryptXml = `<?xml version="1.0"?><rss><channel><item>
      <title>Decrypt Layer Two Activity Update</title>
      <link>https://decrypt.co/news/l2-update</link>
      <description>Rollup activity increases.</description>
      <pubDate>Wed, 02 Dec 2026 12:00:00 GMT</pubDate>
    </item></channel></rss>`;

    let decryptCallCount = 0;
    const coindeskRequests: Array<HeadersInit | undefined> = [];
    const decryptRequests: Array<HeadersInit | undefined> = [];

    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('coindesk.com')) {
        coindeskRequests.push(init?.headers);
        if (new Headers(init?.headers).get('if-none-match') === '"cd-1"') {
          return new Response(null, { status: 304 });
        }
        return new Response(coindeskXml, {
          status: 200,
          headers: { etag: '"cd-1"' },
        });
      }
      if (url.includes('decrypt.co')) {
        decryptRequests.push(init?.headers);
        decryptCallCount += 1;
        if (decryptCallCount === 1) {
          return new Response(decryptXml, { status: 200, headers: { etag: '"dec-1"' } });
        }
        if (new Headers(init?.headers).get('if-none-match') === '"dec-1"') {
          return new Response(null, { status: 304 });
        }
      }
      return new Response(null, { status: 503 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { NEWS_SOURCES } = await import('../lib/news/sources.ts');
    const { fetchRssFeed } = await import('../lib/news/ingestion/rss-fetcher.ts');
    const { fetchPublisherFeeds } = await import('../lib/market-engine/crypto-news/adapters/publisher-feed-adapter.ts');

    const coindeskSource = NEWS_SOURCES.find((s) => s.id === 'coindesk')!;
    const coldFeedCache = new Map<string, Promise<string>>();

    // 1. Concurrent cold pilot fetches issue ONE HTTP request and BOTH capture ETag validators
    const [rssItems, cryptoItems] = await Promise.all([
      fetchRssFeed(coindeskSource, undefined, coldFeedCache),
      fetchPublisherFeeds(undefined, coldFeedCache),
    ]);
    expect(coindeskRequests).toHaveLength(1);
    expect(rssItems.some((a) => a.headline.includes('CoinDesk Live Market Brief'))).toBe(true);
    expect(cryptoItems.some((a) => a.title.includes('CoinDesk Live Market Brief'))).toBe(true);

    const rssKey = `wows:rss:conditional:v1:${encodeURIComponent(coindeskSource.url)}`;
    const cryptoCoindeskKey = `wows:crypto-rss:conditional:v1:${encodeURIComponent(coindeskSource.url)}`;
    expect(redisSet).toHaveBeenCalledWith(rssKey, expect.objectContaining({ etag: '"cd-1"' }), { ex: 21_600 });
    expect(redisSet).toHaveBeenCalledWith(
      cryptoCoindeskKey,
      expect.objectContaining({ etag: '"cd-1"' }),
      { ex: 21_600 },
    );

    // 2. Concurrent warm pilot fetches share ONE 304 HTTP request and refresh BOTH Redis TTLs
    const warmFeedCache = new Map<string, Promise<string>>();
    const [warmRss, warmCrypto] = await Promise.all([
      fetchRssFeed(coindeskSource, undefined, warmFeedCache),
      fetchPublisherFeeds(undefined, warmFeedCache),
    ]);
    expect(coindeskRequests).toHaveLength(2);
    expect(new Headers(coindeskRequests[1]).get('if-none-match')).toBe('"cd-1"');
    expect(redisExpire).toHaveBeenCalledWith(rssKey, 21_600);
    expect(redisExpire).toHaveBeenCalledWith(cryptoCoindeskKey, 21_600);
    expect(warmRss[0]?.headline).toContain('CoinDesk Live Market Brief');
    expect(warmCrypto.some((a) => a.title.includes('CoinDesk Live Market Brief'))).toBe(true);

    // Decrypt also transitioned to warm 304 and refreshed TTL
    expect(decryptRequests).toHaveLength(2);
    const decryptKey = `wows:crypto-rss:conditional:v1:${encodeURIComponent('https://decrypt.co/feed')}`;
    expect(redisExpire).toHaveBeenCalledWith(decryptKey, 21_600);
    expect(warmCrypto.some((a) => a.title.includes('Decrypt Layer Two Activity Update'))).toBe(true);

    const cachedFeed = redisStore.get(rssKey) as { articles: NewsArticle[] };
    expect(cachedFeed.articles).toHaveLength(1);
  });

  it('reproduces overlap-boundary miss on old query and passes incrementally with 1-day DST pad', async () => {
    vi.stubEnv('TURSO_DATABASE_URL', createTempDbUrl());
    vi.resetModules();

    // Exact 10-day anchor inside retained overlap: previous.recent[0].time === baseEnd - WARM_OVERLAP_SECONDS
    const baseEnd = Math.floor(Date.UTC(2026, 10, 9, 14, 30, 0) / 1000);
    const seedBars = Array.from({ length: 15 }, (_, idx) => {
      const daysBack = 14 - idx;
      const time = baseEnd - daysBack * 86_400;
      return { time, open: 100 + idx, high: 102 + idx, low: 99 + idx, close: 101 + idx, volume: 1000 };
    });
    const nextBar = { time: baseEnd + 86_400, open: 120, high: 122, low: 119, close: 121, volume: 1200 };
    const providerBars = [...seedBars, nextBar];

    const requestedRanges: Array<{ from: number; to: number }> = [];
    // Simulate upstream boundary exclusion (strict bar.time > from / DST period1 shift)
    const yahooMock = vi.fn(async (_symbol: string, _interval: string, from: number, to: number) => {
      requestedRanges.push({ from, to });
      return providerBars.filter((bar) => bar.time > from && bar.time <= to);
    });

    vi.doMock('../lib/providers/yahoo-history.ts', () => ({
      mapResolution: () => '1d',
      fetchFromYahoo: yahooMock,
    }));

    const store = await import('../lib/warm-cache/store.ts');
    const windowMod = await import('../lib/warm-cache/window.ts');
    const refreshMod = await import('../lib/warm-cache/refresh.ts');

    await store.writeSeries('AAPL', refreshMod.WARM_RESOLUTION, windowMod.warmPayload(seedBars));

    // Prove previous.recent[0] IS retained in store and old unpadded query fails incrementally
    const states = await store.readRefreshStates(['AAPL'], refreshMod.WARM_RESOLUTION);
    const previous = states.get('AAPL')!;
    expect(previous.recent[0]!.time).toBe(baseEnd - windowMod.WARM_OVERLAP_SECONDS);
    const oldBars = await yahooMock('AAPL', '1d', previous.lastTime - windowMod.WARM_OVERLAP_SECONDS, nextBar.time);
    expect(refreshMod.planIncrement('AAPL', previous, oldBars)).toBeNull();

    requestedRanges.length = 0;
    vi.spyOn(Date, 'now').mockReturnValue(nextBar.time * 1000);

    // Padded query (- DAY_SECONDS) catches previous.recent[0], ignores -11d pad bar, and succeeds incrementally
    const outcomes = await refreshMod.refreshBatch(['AAPL'], { reconcile: new Set() });
    expect(outcomes).toEqual([{ symbol: 'AAPL', bars: 1, ok: true }]);
    expect(requestedRanges).toHaveLength(1);
    expect(requestedRanges[0]!.from).toBe(
      baseEnd - windowMod.WARM_OVERLAP_SECONDS - windowMod.DAY_SECONDS,
    );
  });

  it('fails cleanly on single-caller cold HTTP 503 with zero unhandledRejection events', async () => {
    vi.resetModules();
    vi.stubEnv('NEWS_CONDITIONAL_RSS_SOURCE_IDS', 'coindesk');

    const rejections: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      rejections.push(reason);
    };
    process.on('unhandledRejection', onUnhandled);

    try {
      vi.doMock('../lib/redis/client.ts', () => ({
        getRedis: () => ({
          get: vi.fn(async () => null),
          set: vi.fn(async () => 'OK'),
          expire: vi.fn(async () => 1),
        }),
      }));
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('Unavailable', { status: 503, statusText: 'Service Unavailable' })),
      );

      const { createFeedCache } = await import('../lib/news/ingestion/feed-cache.ts');
      const { fetchConditionalFeed, DEFAULT_RSS_ACCEPT, DEFAULT_RSS_USER_AGENT } = await import(
        '../lib/news/ingestion/conditional-feed.ts'
      );
      const { NEWS_SOURCES } = await import('../lib/news/sources.ts');
      const { fetchRssFeed } = await import('../lib/news/ingestion/rss-fetcher.ts');

      await expect(
        fetchConditionalFeed({
          sourceId: 'coindesk',
          url: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
          redisKey: 'wows:rss:conditional:v1:coindesk-503',
          feedCache: createFeedCache(),
          headers: { 'User-Agent': DEFAULT_RSS_USER_AGENT, Accept: DEFAULT_RSS_ACCEPT },
          signal: AbortSignal.timeout(5000),
          fetchInit: { cache: 'no-store' },
          validateCached: (s): s is { etag?: string } => Boolean(s && typeof s === 'object'),
        }),
      ).rejects.toThrow('HTTP 503');

      const coindeskSource = NEWS_SOURCES.find((s) => s.id === 'coindesk')!;
      const articles = await fetchRssFeed(coindeskSource, undefined, createFeedCache());
      expect(articles).toEqual([]);

      await new Promise((resolve) => setTimeout(resolve, 15));
      expect(rejections).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('handles mixed pilot directions and survives Redis read/write failures', async () => {
    vi.resetModules();

    const redisStore = new Map<string, unknown>();
    const redisGet = vi.fn(async (key: string) => redisStore.get(key) ?? null);
    const redisSet = vi.fn(async (key: string, val: unknown) => {
      redisStore.set(key, val);
      return 'OK';
    });
    vi.doMock('../lib/redis/client.ts', () => ({
      getRedis: () => ({ get: redisGet, set: redisSet, expire: vi.fn(async () => 1) }),
    }));

    const sampleXml = `<?xml version="1.0"?><rss><channel><item>
      <title>Shared Mixed Pilot Feed Story Today</title>
      <link>https://example.com/mixed-pilot</link>
      <description>Mixed pilot update.</description>
      <pubDate>Wed, 02 Dec 2026 12:00:00 GMT</pubDate>
    </item></channel></rss>`;

    let fetchCount = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        fetchCount += 1;
        return new Response(sampleXml, {
          status: 200,
          headers: {
            etag: `"mix-${fetchCount}"`,
            'last-modified': 'Wed, 02 Dec 2026 12:00:00 GMT',
          },
        });
      }),
    );

    const { createFeedCache } = await import('../lib/news/ingestion/feed-cache.ts');
    const { fetchConditionalFeed, DEFAULT_RSS_ACCEPT, DEFAULT_RSS_USER_AGENT } = await import(
      '../lib/news/ingestion/conditional-feed.ts'
    );
    const { NEWS_SOURCES } = await import('../lib/news/sources.ts');
    const { fetchRssFeed } = await import('../lib/news/ingestion/rss-fetcher.ts');

    const headers = { 'User-Agent': DEFAULT_RSS_USER_AGENT, Accept: DEFAULT_RSS_ACCEPT };
    const isValid = (s: unknown): s is { etag?: string; lastModified?: string; xml?: string } =>
      Boolean(s && typeof s === 'object');

    // Direction 1: non-pilot starts first, pilot joins in same cycle and captures validators
    vi.stubEnv('NEWS_CONDITIONAL_RSS_SOURCE_IDS', 'pilot-b');
    const dir1Cache = createFeedCache();
    const nonPilot1 = fetchConditionalFeed({
      sourceId: 'non-pilot-a',
      url: 'https://example.com/shared.xml',
      redisKey: 'k:np:1',
      feedCache: dir1Cache,
      headers,
      signal: AbortSignal.timeout(5000),
      fetchInit: { cache: 'no-store' },
      validateCached: isValid,
    });
    const pilot1 = fetchConditionalFeed({
      sourceId: 'pilot-b',
      url: 'https://example.com/shared.xml',
      redisKey: 'k:p:1',
      feedCache: dir1Cache,
      headers,
      signal: AbortSignal.timeout(5000),
      fetchInit: { cache: 'no-store' },
      validateCached: isValid,
    });
    const [resNp1, resP1] = await Promise.all([nonPilot1, pilot1]);
    expect(fetchCount).toBe(1);
    expect(resNp1.xmlText).toContain('Shared Mixed Pilot Feed Story');
    expect(resP1.xmlText).toContain('Shared Mixed Pilot Feed Story');
    await resP1.save((v) => ({ ...v, xml: resP1.xmlText ?? '' }));
    expect(redisStore.get('k:p:1')).toEqual({
      etag: '"mix-1"',
      lastModified: 'Wed, 02 Dec 2026 12:00:00 GMT',
      xml: sampleXml,
    });

    // Direction 2: cold pilot executes first and non-pilot reuses the cached cycle response
    const dir2Cache = createFeedCache();
    const resP2 = await fetchConditionalFeed({
      sourceId: 'pilot-b',
      url: 'https://example.com/shared2.xml',
      redisKey: 'k:p:2',
      feedCache: dir2Cache,
      headers,
      signal: AbortSignal.timeout(5000),
      fetchInit: { cache: 'no-store' },
      validateCached: isValid,
    });
    await resP2.save((v) => ({ ...v, xml: resP2.xmlText ?? '' }));
    const resNp2 = await fetchConditionalFeed({
      sourceId: 'non-pilot-a',
      url: 'https://example.com/shared2.xml',
      redisKey: 'k:np:2',
      feedCache: dir2Cache,
      headers,
      signal: AbortSignal.timeout(5000),
      fetchInit: { cache: 'no-store' },
      validateCached: isValid,
    });
    expect(fetchCount).toBe(2);
    expect(resNp2.xmlText).toContain('Shared Mixed Pilot Feed Story');
    expect(redisStore.get('k:p:2')).toEqual({
      etag: '"mix-2"',
      lastModified: 'Wed, 02 Dec 2026 12:00:00 GMT',
      xml: sampleXml,
    });

    // Direction 2b: concurrent Promise.all([coldPilot, nonPilot]) still shares 1 fetch and populates Redis
    const dir2bCache = createFeedCache();
    const [resP2b, resNp2b] = await Promise.all([
      fetchConditionalFeed({
        sourceId: 'pilot-b',
        url: 'https://example.com/shared2b.xml',
        redisKey: 'k:p:2b',
        feedCache: dir2bCache,
        headers,
        signal: AbortSignal.timeout(5000),
        fetchInit: { cache: 'no-store' },
        validateCached: isValid,
      }),
      fetchConditionalFeed({
        sourceId: 'non-pilot-a',
        url: 'https://example.com/shared2b.xml',
        redisKey: 'k:np:2b',
        feedCache: dir2bCache,
        headers,
        signal: AbortSignal.timeout(5000),
        fetchInit: { cache: 'no-store' },
        validateCached: isValid,
      }),
    ]);
    await resP2b.save((v) => ({ ...v, xml: resP2b.xmlText ?? '' }));
    expect(fetchCount).toBe(3);
    expect(resNp2b.xmlText).toContain('Shared Mixed Pilot Feed Story');
    expect(redisStore.get('k:p:2b')).toEqual({
      etag: '"mix-3"',
      lastModified: 'Wed, 02 Dec 2026 12:00:00 GMT',
      xml: sampleXml,
    });

    // Redis read and write failure still falls back to upstream fetch and returns articles
    vi.stubEnv('NEWS_CONDITIONAL_RSS_SOURCE_IDS', 'coindesk');
    redisGet.mockRejectedValueOnce(new Error('Redis ECONNRESET'));
    redisSet.mockRejectedValueOnce(new Error('Redis write failed'));
    const coindesk = NEWS_SOURCES.find((s) => s.id === 'coindesk')!;
    const recovered = await fetchRssFeed(coindesk, undefined, createFeedCache());
    expect(fetchCount).toBe(4);
    expect(recovered[0]?.headline).toContain('Shared Mixed Pilot Feed Story');
  });

  it('never shares responses across differing Accept headers and enforces per-consumer size limits', async () => {
    vi.resetModules();
    vi.stubEnv('NEWS_CONDITIONAL_RSS_SOURCE_IDS', 'coindesk');
    vi.doMock('../lib/redis/client.ts', () => ({ getRedis: () => null }));

    const rssXml = `<?xml version="1.0"?><rss><channel><item><title>RSS Version</title></item></channel></rss>`;
    const atomXml = `<?xml version="1.0"?><feed><entry><title>Atom Version</title></entry></feed>`;
    const padding = 'A'.repeat(1_650_000);
    const largeCoindeskXml = `<?xml version="1.0"?><rss><channel><item>
      <title>Large CoinDesk Market Brief Today</title>
      <link>https://www.coindesk.com/markets/large-brief</link>
      <description>${padding}</description>
      <pubDate>Wed, 02 Dec 2026 12:00:00 GMT</pubDate>
    </item></channel></rss>`;

    const seenAccepts: string[] = [];
    const coindeskRequests: Array<Headers> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const headers = new Headers(init?.headers);
        if (url.includes('representation-test.example')) {
          const accept = headers.get('accept') ?? '';
          seenAccepts.push(accept);
          return new Response(accept.includes('atom') ? atomXml : rssXml, { status: 200 });
        }
        if (url.includes('coindesk.com')) {
          coindeskRequests.push(headers);
          return new Response(largeCoindeskXml, { status: 200, headers: { etag: '"cd-large"' } });
        }
        return new Response(null, { status: 503 });
      }),
    );

    const { createFeedCache } = await import('../lib/news/ingestion/feed-cache.ts');
    const { fetchConditionalFeed } = await import('../lib/news/ingestion/conditional-feed.ts');
    const { NEWS_SOURCES } = await import('../lib/news/sources.ts');
    const { fetchRssFeed } = await import('../lib/news/ingestion/rss-fetcher.ts');
    const { fetchPublisherFeeds } = await import('../lib/market-engine/crypto-news/adapters/publisher-feed-adapter.ts');

    const acceptCache = createFeedCache();
    const [rssRes, atomRes] = await Promise.all([
      fetchConditionalFeed({
        sourceId: 'rep-rss',
        url: 'https://representation-test.example/feed',
        redisKey: 'k:rep:1',
        feedCache: acceptCache,
        headers: { Accept: 'application/rss+xml', 'User-Agent': 'WOWS-Test' },
        signal: AbortSignal.timeout(5000),
        fetchInit: { cache: 'no-store' },
        validateCached: (s): s is { etag?: string } => Boolean(s && typeof s === 'object'),
      }),
      fetchConditionalFeed({
        sourceId: 'rep-atom',
        url: 'https://representation-test.example/feed',
        redisKey: 'k:rep:2',
        feedCache: acceptCache,
        headers: { Accept: 'application/atom+xml', 'User-Agent': 'WOWS-Test' },
        signal: AbortSignal.timeout(5000),
        fetchInit: { cache: 'no-store' },
        validateCached: (s): s is { etag?: string } => Boolean(s && typeof s === 'object'),
      }),
    ]);
    expect(seenAccepts).toHaveLength(2);
    expect(rssRes.xmlText).toContain('RSS Version');
    expect(atomRes.xmlText).toContain('Atom Version');

    // Shared CoinDesk payload (1.65 MB): passes rss-fetcher (2 MiB) but exceeds publisher-feed-adapter (1.5 MB)
    const sizeCache = createFeedCache();
    const coindesk = NEWS_SOURCES.find((s) => s.id === 'coindesk')!;
    const [marketItems, cryptoItems] = await Promise.all([
      fetchRssFeed(coindesk, undefined, sizeCache),
      fetchPublisherFeeds(undefined, sizeCache),
    ]);
    expect(coindeskRequests).toHaveLength(1);
    expect(marketItems.some((a) => a.headline.includes('Large CoinDesk Market Brief'))).toBe(true);
    expect(cryptoItems.some((a) => a.title.includes('Large CoinDesk Market Brief'))).toBe(false);
  });

  it('decouples shared fetch deadlines when either the first caller or joiner cancels and bounds upstream stalls', async () => {
    vi.resetModules();
    vi.doMock('../lib/redis/client.ts', () => ({ getRedis: () => null }));

    const rejections: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      rejections.push(reason);
    };
    process.on('unhandledRejection', onUnhandled);

    try {
      const sampleXml = `<?xml version="1.0"?><rss><channel><item><title>Recovered</title></item></channel></rss>`;

      type DeferredFetch = {
        resolve: (res: Response) => void;
        reject: (err: unknown) => void;
        signal: AbortSignal;
      };
      const pendingFetches: DeferredFetch[] = [];

      vi.stubGlobal(
        'fetch',
        vi.fn((_url: string | URL | Request, init?: RequestInit) => {
          const signal = init?.signal as AbortSignal;
          return new Promise<Response>((resolve, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason), { once: true });
            pendingFetches.push({ resolve, reject, signal });
          });
        }),
      );

      const { createFeedCache } = await import('../lib/news/ingestion/feed-cache.ts');
      const { fetchConditionalFeed } = await import('../lib/news/ingestion/conditional-feed.ts');
      const isValid = (s: unknown): s is { etag?: string } => Boolean(s && typeof s === 'object');

      // 1. Cancelled joiner aborts early; first caller still completes cleanly
      const joinerCache = createFeedCache();
      const firstCtrl1 = new AbortController();
      const joinerCtrl1 = new AbortController();
      const pFirst1 = fetchConditionalFeed({
        sourceId: 's1',
        url: 'https://example.com/cancel-joiner.xml',
        redisKey: 'k1',
        feedCache: joinerCache,
        headers: { Accept: 'application/rss+xml' },
        signal: firstCtrl1.signal,
        fetchInit: { cache: 'no-store' },
        validateCached: isValid,
      });
      const pJoiner1 = fetchConditionalFeed({
        sourceId: 's2',
        url: 'https://example.com/cancel-joiner.xml',
        redisKey: 'k2',
        feedCache: joinerCache,
        headers: { Accept: 'application/rss+xml' },
        signal: joinerCtrl1.signal,
        fetchInit: { cache: 'no-store' },
        validateCached: isValid,
      });
      await new Promise((r) => setTimeout(r, 5));
      joinerCtrl1.abort(new DOMException('Joiner aborted', 'AbortError'));
      await expect(pJoiner1).rejects.toThrow('Joiner aborted');
      expect(pendingFetches[0]!.signal.aborted).toBe(false);
      pendingFetches[0]!.resolve(new Response(sampleXml, { status: 200 }));
      expect((await pFirst1).xmlText).toContain('Recovered');

      // 2. Cancelled first caller aborts early without killing upstream request; joiner succeeds
      const firstCancelCache = createFeedCache();
      const firstCtrl2 = new AbortController();
      const joinerCtrl2 = new AbortController();
      const pFirst2 = fetchConditionalFeed({
        sourceId: 's1',
        url: 'https://example.com/cancel-first.xml',
        redisKey: 'k3',
        feedCache: firstCancelCache,
        headers: { Accept: 'application/rss+xml' },
        signal: firstCtrl2.signal,
        fetchInit: { cache: 'no-store' },
        validateCached: isValid,
      });
      const pJoiner2 = fetchConditionalFeed({
        sourceId: 's2',
        url: 'https://example.com/cancel-first.xml',
        redisKey: 'k4',
        feedCache: firstCancelCache,
        headers: { Accept: 'application/rss+xml' },
        signal: joinerCtrl2.signal,
        fetchInit: { cache: 'no-store' },
        validateCached: isValid,
      });
      await new Promise((r) => setTimeout(r, 5));
      firstCtrl2.abort(new DOMException('First aborted', 'AbortError'));
      await expect(pFirst2).rejects.toThrow('First aborted');
      expect(pendingFetches[1]!.signal.aborted).toBe(false);
      pendingFetches[1]!.resolve(new Response(sampleXml, { status: 200 }));
      expect((await pJoiner2).xmlText).toContain('Recovered');

      // 3. Cancelled sole caller followed by late HTTP 503 emits zero unhandledRejection
      const soleCtrl = new AbortController();
      const pSole = fetchConditionalFeed({
        sourceId: 's3',
        url: 'https://example.com/cancel-sole.xml',
        redisKey: 'k5',
        feedCache: createFeedCache(),
        headers: { Accept: 'application/rss+xml' },
        signal: soleCtrl.signal,
        fetchInit: { cache: 'no-store' },
        validateCached: isValid,
      });
      await new Promise((r) => setTimeout(r, 5));
      soleCtrl.abort(new DOMException('Sole aborted', 'AbortError'));
      await expect(pSole).rejects.toThrow('Sole aborted');
      pendingFetches[2]!.resolve(new Response('Down', { status: 503, statusText: 'Service Unavailable' }));

      // 4. Shared request honors its own bounded upstreamTimeoutMs even if callers don't abort
      const pBounded = fetchConditionalFeed({
        sourceId: 's4',
        url: 'https://example.com/hang.xml',
        redisKey: 'k6',
        feedCache: createFeedCache(),
        headers: { Accept: 'application/rss+xml' },
        signal: new AbortController().signal,
        fetchInit: { cache: 'no-store' },
        upstreamTimeoutMs: 25,
        validateCached: isValid,
      });
      await expect(pBounded).rejects.toThrow();

      await new Promise((r) => setTimeout(r, 15));
      expect(rejections).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('bounds stalled Redis GET/SET/EXPIRE operations and avoids fallback writes on 304 EXPIRE misses', async () => {
    vi.resetModules();
    vi.stubEnv('NEWS_CONDITIONAL_RSS_SOURCE_IDS', 'coindesk');

    const rejections: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      rejections.push(reason);
    };
    process.on('unhandledRejection', onUnhandled);

    try {
      const redisStore = new Map<string, unknown>();
      let getBehavior: 'map' | 'hang' = 'map';
      let setBehavior: 'map' | 'hang' = 'map';
      let expireImpl: (key: string) => Promise<number> = async (key) => (redisStore.has(key) ? 1 : 0);

      const redisMock = {
        get: vi.fn((key: string) =>
          getBehavior === 'hang' ? new Promise<unknown>(() => undefined) : Promise.resolve(redisStore.get(key) ?? null),
        ),
        set: vi.fn((key: string, val: unknown) => {
          if (setBehavior === 'hang') return new Promise<string>(() => undefined);
          redisStore.set(key, val);
          return Promise.resolve('OK');
        }),
        expire: vi.fn((key: string) => expireImpl(key)),
      };
      vi.doMock('../lib/redis/client.ts', () => ({ getRedis: () => redisMock }));

      const sampleXml = `<?xml version="1.0"?><rss><channel><item>
        <title>CoinDesk Bounded Redis Recovery Report</title>
        <link>https://www.coindesk.com/markets/bounded-redis</link>
        <description>Crypto markets update.</description>
        <pubDate>Wed, 02 Dec 2026 12:00:00 GMT</pubDate>
      </item></channel></rss>`;

      const fetchRequests: Headers[] = [];
      let nextStatus: 200 | 304 = 200;
      vi.stubGlobal(
        'fetch',
        vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
          fetchRequests.push(new Headers(init?.headers));
          if (nextStatus === 304) return new Response(null, { status: 304 });
          return new Response(sampleXml, { status: 200, headers: { etag: '"fresh-etag"' } });
        }),
      );

      const { createFeedCache } = await import('../lib/news/ingestion/feed-cache.ts');
      const { fetchConditionalFeed } = await import('../lib/news/ingestion/conditional-feed.ts');
      const isValid = (s: unknown): s is { etag?: string; xml?: string } => Boolean(s && typeof s === 'object');

      // 1. Aborting caller while Redis GET hangs rejects immediately without waiting for Redis
      getBehavior = 'hang';
      const abortCtrl = new AbortController();
      const pendingAbort = fetchConditionalFeed({
        sourceId: 'coindesk',
        url: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
        redisKey: 'wows:rss:conditional:stalled',
        feedCache: createFeedCache(),
        headers: { Accept: 'application/rss+xml' },
        signal: abortCtrl.signal,
        redisTimeoutMs: 5000,
        validateCached: isValid,
      });
      await new Promise((r) => setTimeout(r, 5));
      abortCtrl.abort(new DOMException('Caller aborted during Redis GET', 'AbortError'));
      await expect(pendingAbort).rejects.toThrow('Caller aborted during Redis GET');
      expect(fetchRequests).toHaveLength(0);

      // 2. Stalled Redis GET & SET time out cleanly when caller still has time -> fetches upstream unconditionally
      setBehavior = 'hang';
      const timedOutRedis = await fetchConditionalFeed({
        sourceId: 'coindesk',
        url: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
        redisKey: 'wows:rss:conditional:stalled',
        feedCache: createFeedCache(),
        headers: { Accept: 'application/rss+xml' },
        signal: AbortSignal.timeout(5000),
        redisTimeoutMs: 25,
        validateCached: isValid,
      });
      await timedOutRedis.save((v) => ({ ...v, xml: timedOutRedis.xmlText ?? '' }));
      expect(fetchRequests).toHaveLength(1);
      expect(fetchRequests[0]!.get('if-none-match')).toBeNull();
      expect(timedOutRedis.xmlText).toContain('CoinDesk Bounded Redis Recovery Report');

      // 3. On 304 EXPIRE miss + concurrent Redis update, cached result returns and newer entry survives
      getBehavior = 'map';
      setBehavior = 'map';
      nextStatus = 304;
      const rssKey = `wows:rss:conditional:v1:${encodeURIComponent('https://www.coindesk.com/arc/outboundfeeds/rss/')}`;
      const v1Entry = { etag: '"v1"', articles: [{ headline: 'Older v1', sourceId: 'coindesk' }] };
      const v2Entry = { etag: '"v2"', articles: [{ headline: 'Newer v2', sourceId: 'coindesk' }] };
      redisStore.set(rssKey, v1Entry);
      redisMock.set.mockClear();

      expireImpl = async (key) => {
        // Concurrent worker writes v2 right before EXPIRE sees old key missing
        redisStore.set(key, v2Entry);
        return 0;
      };
      const missResult = await fetchConditionalFeed({
        sourceId: 'coindesk',
        url: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
        redisKey: rssKey,
        feedCache: createFeedCache(),
        headers: { Accept: 'application/rss+xml' },
        signal: AbortSignal.timeout(5000),
        validateCached: (s): s is typeof v1Entry => Boolean(s && typeof s === 'object' && 'articles' in s),
      });
      expect(missResult.cached).toEqual(v1Entry);
      expect(redisMock.set).not.toHaveBeenCalled();
      expect(redisStore.get(rssKey)).toEqual(v2Entry);

      // 4. Stalled or erroring EXPIRE also leaves newer entry untouched and returns cached data
      redisStore.set(rssKey, v1Entry);
      expireImpl = () => {
        redisStore.set(rssKey, v2Entry);
        return Promise.reject(new Error('EXPIRE failure'));
      };
      const errResult = await fetchConditionalFeed({
        sourceId: 'coindesk',
        url: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
        redisKey: rssKey,
        feedCache: createFeedCache(),
        headers: { Accept: 'application/rss+xml' },
        signal: AbortSignal.timeout(5000),
        validateCached: (s): s is typeof v1Entry => Boolean(s && typeof s === 'object' && 'articles' in s),
      });
      expect(errResult.cached).toEqual(v1Entry);
      expect(redisMock.set).not.toHaveBeenCalled();
      expect(redisStore.get(rssKey)).toEqual(v2Entry);

      redisStore.set(rssKey, v1Entry);
      expireImpl = () => new Promise<number>(() => undefined);
      const hangExpireResult = await fetchConditionalFeed({
        sourceId: 'coindesk',
        url: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
        redisKey: rssKey,
        feedCache: createFeedCache(),
        headers: { Accept: 'application/rss+xml' },
        signal: AbortSignal.timeout(5000),
        redisTimeoutMs: 25,
        validateCached: (s): s is typeof v1Entry => Boolean(s && typeof s === 'object' && 'articles' in s),
      });
      expect(hangExpireResult.cached).toEqual(v1Entry);
      expect(redisMock.set).not.toHaveBeenCalled();

      await new Promise((r) => setTimeout(r, 15));
      expect(rejections).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
});
