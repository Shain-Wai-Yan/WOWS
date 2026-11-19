import { createClient, type Client } from '@libsql/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { storedStory } from './fixtures/news-story.ts';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const redis = vi.hoisted(() => ({ getClient: vi.fn() }));
vi.mock('../lib/redis/client.ts', () => ({ getRedis: redis.getClient }));
let db: Client;
let directory: string;
beforeEach(() => {
  vi.resetModules();
  redis.getClient.mockReset().mockReturnValue(null);
  directory = mkdtempSync(join(tmpdir(), 'wows-crypto-'));
  const databaseUrl = 'file:' + join(directory, 'test.db');
  db = createClient({ url: databaseUrl });
  vi.doMock('@libsql/client', () => ({ createClient: () => db }));
  vi.stubEnv('TURSO_DATABASE_URL', databaseUrl); vi.stubEnv('FINNHUB_API_KEY', 'test-only-key');
  vi.stubEnv('VERCEL', ''); vi.stubEnv('COST_CONTROL_ENFORCEMENT', 'false');
});
afterEach(() => { db.close(); rmSync(directory, { recursive: true, force: true }); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.doUnmock('@libsql/client'); });

const rss = (title: string, path: string) => `<rss><channel><item><title>${title}</title><link>https://news.test/${path}</link><description>${title}</description><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`;
const providers = () => vi.fn(async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes('finnhub.io')) return Response.json(url.includes('category=crypto')
    ? [{ headline: 'Bitcoin ETF inflows reach new weekly record', url: 'https://news.test/btc-a', source: 'Finnhub Wire', datetime: Math.floor(Date.now() / 1000) }]
    : [{ headline: 'Federal Reserve signals interest rate cuts as inflation cools', url: 'https://news.test/macro', source: 'Macro Wire', datetime: Math.floor(Date.now() / 1000) }]);
  if (url.includes('cointelegraph')) return new Response(rss('Bitcoin ETF inflows reach new weekly record', 'btc-b'));
  if (url.includes('decrypt')) return new Response(rss('Ethereum mainnet upgrade improves validator security', 'eth'));
  if (url.includes('coindesk')) return new Response(rss('Circle expands USDC stablecoin settlement network', 'usdc'));
  return new Response('', { status: 503 });
});

it('collects real adapter fixtures, clusters, persists, and serves API/watchlist reads without any further provider or exchange fetch', async () => {
  const fetcher = providers(); vi.stubGlobal('fetch', fetcher);
  const store = await import('../lib/news/storage/turso-store.ts');
  await store.writeNewsSnapshot([storedStory]);
  const { refreshCryptoNewsSnapshot } = await import('../lib/market-engine/crypto-news/refresh.ts');
  expect(await refreshCryptoNewsSnapshot()).toMatchObject({ published: true });
  expect(fetcher).toHaveBeenCalledTimes(7);
  const durable = await import('../lib/market-engine/crypto-news/storage.ts');
  const snapshot = await durable.readCryptoNewsSnapshot();
  expect(snapshot?.articles.find((a) => a.primaryAsset === 'BTC')?.clusterSize).toBe(2);
  expect(await store.readNewsSnapshot()).toEqual([storedStory]);

  fetcher.mockImplementation(async () => { throw new Error('Read path attempted provider/exchange refresh'); }); fetcher.mockClear();
  const { queryCryptoNews } = await import('../lib/market-engine/crypto-news/news-engine.ts');
  const bitcoin = await queryCryptoNews({ symbol: 'BINANCE:BTCUSDT', watchlist: ['BTC-USDT'] });
  expect(bitcoin.articles).toHaveLength(1); expect(bitcoin.articles[0].mentionsCount).toBe(1);
  expect(bitcoin.articles[0].primaryAssetChange).toBeNull();
  const otherUser = await queryCryptoNews({ symbol: 'BTC', watchlist: ['ETH-USDT'] });
  expect(otherUser.articles[0].mentionsCount).toBe(0);
  const stablecoin = await queryCryptoNews({ tab: 'your_assets', watchlist: ['USDC'] });
  expect(stablecoin.articles.some((a) => a.relatedAssets.includes('USDC'))).toBe(true);
  const macro = await queryCryptoNews({ tab: 'macro' });
  expect(macro.articles.some((a) => a.title.includes('Federal Reserve'))).toBe(true);
  const defaults = await queryCryptoNews({ tab: 'your_assets' });
  expect(defaults.yourAssetsCount).toBe(defaults.total);
  expect((await queryCryptoNews({ search: 'validator' })).articles).toHaveLength(1);
  const { GET } = await import('../app/api/crypto/news/route.ts');
  const response = await GET(new Request('http://test/api/crypto/news?watchlist=BTC&refresh=1'));
  expect(response.status).toBe(200); expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect((await response.json()).articles.length).toBeGreaterThan(0);
  expect(fetcher).not.toHaveBeenCalled();
  expect(snapshot?.articles.every((a) => a.mentionsCount === undefined)).toBe(true);
  const { state } = await import('../lib/market-engine/crypto-pulse/state.ts');
  const prior = state.compositesByBase;
  const expires = state.cacheExpiresAt;
  try {
    state.compositesByBase = new Map([['BTC', { change24h: 2.5 } as never]]);
    state.cacheExpiresAt = Date.now() + 60_000;
    expect((await queryCryptoNews({ symbol: 'BTC' })).articles[0].primaryAssetChange).toBe(2.5);
    state.cacheExpiresAt = 0;
    expect((await queryCryptoNews({ symbol: 'BTC' })).articles[0].primaryAssetChange).toBeNull();
  } finally { state.compositesByBase = prior; state.cacheExpiresAt = expires; }
});

it('survives a cold worker restart, merges stored archive coverage and preserves data during empty provider outages', async () => {
  vi.stubGlobal('fetch', providers());
  const firstWorker = await import('../lib/market-engine/crypto-news/refresh.ts');
  await firstWorker.refreshCryptoNewsSnapshot();
  vi.resetModules();
  vi.stubGlobal('fetch', vi.fn(async (input) => String(input).includes('decrypt')
    ? new Response(rss('Solana validators release a new performance upgrade', 'sol')) : Response.json([])));
  const restarted = await import('../lib/market-engine/crypto-news/refresh.ts');
  await restarted.refreshCryptoNewsSnapshot();
  const store = await import('../lib/market-engine/crypto-news/storage.ts');
  const before = await store.readCryptoNewsSnapshot();
  expect(before?.articles.some((a) => a.primaryAsset === 'BTC')).toBe(true);
  expect(before?.articles.some((a) => a.primaryAsset === 'SOL')).toBe(true);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
  expect(await restarted.refreshCryptoNewsSnapshot()).toEqual({ published: false, count: 0 });
  expect(await store.readCryptoNewsSnapshot()).toEqual(before);
});

it('cold Vercel-style reads return stored/empty data and refresh requests never call providers', async () => {
  vi.stubEnv('VERCEL', '1');
  const fetcher = vi.fn(async () => { throw new Error('Unexpected provider call'); }); vi.stubGlobal('fetch', fetcher);
  const { queryCryptoNews } = await import('../lib/market-engine/crypto-news/news-engine.ts');
  const responses = await Promise.all(Array.from({ length: 100 }, () => queryCryptoNews({ forceRefresh: true })));
  expect(responses.every((r) => r.s === 'ok' && r.articles.length === 0)).toBe(true);
  expect(fetcher).not.toHaveBeenCalled();
  const { refreshCryptoNewsSnapshot } = await import('../lib/market-engine/crypto-news/refresh.ts');
  await expect(refreshCryptoNewsSnapshot()).rejects.toThrow('Vercel');
});

it('aborted and failed durable publications leave the preceding crypto snapshot intact', async () => {
  vi.stubGlobal('fetch', providers());
  const { refreshCryptoNewsSnapshot } = await import('../lib/market-engine/crypto-news/refresh.ts');
  await refreshCryptoNewsSnapshot();
  const store = await import('../lib/market-engine/crypto-news/storage.ts');
  const before = await store.readCryptoNewsSnapshot();
  const controller = new AbortController(); controller.abort();
  await expect(refreshCryptoNewsSnapshot({ signal: controller.signal })).rejects.toThrow();
  await db.execute(`CREATE TRIGGER reject_write BEFORE INSERT ON news_snapshot_checks
    BEGIN SELECT RAISE(ABORT, 'Write failed'); END`);
  await expect(refreshCryptoNewsSnapshot()).rejects.toThrow('Write failed');
  expect(await store.readCryptoNewsSnapshot()).toEqual(before);
});

it('workstation reads keep the response contract without resurrecting the authenticated Finnhub fallback', async () => {
  vi.stubEnv('VERCEL', '1');
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('Unexpected news provider call'); }));
  const { getWorkstationNews } = await import('../lib/news/workstation.ts');
  const result = await getWorkstationNews(['BTC-USDT', 'AAPL'], { allowExternalProvider: true });
  expect(Array.isArray(result.articles)).toBe(true); expect(fetch).not.toHaveBeenCalled();
});

it('publishes durable data through a Redis outage and falls back when Redis contains corrupt data', async () => {
  const cache = { get: vi.fn().mockRejectedValue(new Error('Redis down')), set: vi.fn().mockRejectedValue(new Error('Redis down')) };
  redis.getClient.mockReturnValue(cache);
  vi.stubGlobal('fetch', providers());
  const { refreshCryptoNewsSnapshot } = await import('../lib/market-engine/crypto-news/refresh.ts');
  expect((await refreshCryptoNewsSnapshot()).published).toBe(true);
  expect(cache.set).toHaveBeenCalledTimes(1);
  cache.get.mockResolvedValue('{corrupt-json');
  const { queryCryptoNews } = await import('../lib/market-engine/crypto-news/news-engine.ts');
  expect((await queryCryptoNews()).articles.length).toBeGreaterThan(0);
});

it('serves the in-process last-good snapshot when both durable and Redis storage fail', async () => {
  vi.stubGlobal('fetch', providers());
  const { refreshCryptoNewsSnapshot } = await import('../lib/market-engine/crypto-news/refresh.ts');
  await refreshCryptoNewsSnapshot();
  const { queryCryptoNews } = await import('../lib/market-engine/crypto-news/news-engine.ts');
  const before = await queryCryptoNews();
  redis.getClient.mockReturnValue({ get: vi.fn().mockRejectedValue(new Error('Redis down')) });
  vi.spyOn(db, 'execute').mockRejectedValue(new Error('Turso down'));
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000);
  expect((await queryCryptoNews({ forceRefresh: true })).articles).toEqual(before.articles);
});

it('stored crypto snapshots cannot carry user-specific annotations into another request', async () => {
  vi.stubGlobal('fetch', providers());
  const { refreshCryptoNewsSnapshot } = await import('../lib/market-engine/crypto-news/refresh.ts');
  await refreshCryptoNewsSnapshot();
  const { readCryptoNewsSnapshot } = await import('../lib/market-engine/crypto-news/storage.ts');
  const snapshot = await readCryptoNewsSnapshot();
  const { parseCryptoSnapshot } = await import('../lib/market-engine/crypto-news/snapshot.ts');
  const sanitized = parseCryptoSnapshot({ ...snapshot, articles: snapshot!.articles.map((a) => ({ ...a, mentionsCount: 99, userId: 'private-user' })) });
  expect(sanitized?.articles.every((a) => !('mentionsCount' in a) && !('userId' in a))).toBe(true);
});

it('a failed durable archive read never gets interpreted as a fresh empty archive', async () => {
  const fetcher = providers(); vi.stubGlobal('fetch', fetcher);
  const { refreshCryptoNewsSnapshot } = await import('../lib/market-engine/crypto-news/refresh.ts');
  await refreshCryptoNewsSnapshot();
  const { readCryptoNewsSnapshot } = await import('../lib/market-engine/crypto-news/storage.ts');
  const before = await readCryptoNewsSnapshot(); fetcher.mockClear();
  const broken = vi.spyOn(db, 'execute').mockRejectedValue(new Error('Database unavailable'));
  await expect(refreshCryptoNewsSnapshot()).rejects.toThrow('archive could not be read');
  expect(fetcher).not.toHaveBeenCalled();
  broken.mockRestore();
  expect(await readCryptoNewsSnapshot()).toEqual(before);
});
