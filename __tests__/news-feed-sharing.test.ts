import { afterEach, expect, it, vi } from 'vitest';
import { fetchRssFeed } from '../lib/news/ingestion/rss-fetcher.ts';
import { fetchPublisherFeeds } from '../lib/market-engine/crypto-news/adapters/publisher-feed-adapter.ts';
import { NEWS_SOURCES } from '../lib/news/sources.ts';
const cache = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('../lib/redis/client.ts', () => ({ getRedis: () => cache }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
it('shares overlapping public publisher fetches within a cycle and respects fresh cycle boundaries', async () => {
  const url = 'https://www.coindesk.com/arc/outboundfeeds/rss/';
  const fetcher = vi.fn<(input: RequestInfo | URL) => Promise<Response>>(async () => new Response('<rss><channel><item><title>Bitcoin ETF inflows reach new weekly record</title><link>https://example.test/bitcoin</link><description>Bitcoin market update</description></item></channel></rss>'));
  vi.stubGlobal('fetch', fetcher);
  const source = NEWS_SOURCES.find(s => s.url === url)!;
  for (let cycle = 0; cycle < 2; cycle++) {
    const cache = new Map<string, Promise<string>>();
    const [market, crypto] = await Promise.all([fetchRssFeed(source, undefined, cache), fetchPublisherFeeds(undefined, cache)]);
    expect(market.length).toBeGreaterThan(0);
    expect(crypto.some(a => a.source === 'CoinDesk')).toBe(true);
    expect(fetcher.mock.calls.filter(args => String(args[0]) === url)).toHaveLength(cycle + 1);
  }
});

it('reuses parsed articles on 304 and reads a changed body for an existing article', async () => {
  const source = NEWS_SOURCES.find(s => s.id === 'cnbc-finance')!;
  vi.stubEnv('NEWS_CONDITIONAL_RSS_SOURCE_IDS', source.id);
  const xml = (description: string) => `<rss><channel><item><title>Markets rise as US yields ease</title>
    <link>https://example.test/markets</link><pubDate>Tue, 01 Dec 2026 12:00:00 GMT</pubDate>
    <description>${description}</description></item></channel></rss>`;
  const fetcher = vi.fn()
    .mockResolvedValueOnce(new Response(xml('Initial market report'), { headers: { etag: '"v1"' } }))
    .mockResolvedValueOnce(new Response(null, { status: 304 }))
    .mockResolvedValueOnce(new Response(xml('Corrected market report'), { headers: { etag: '"v2"' } }));
  cache.get.mockResolvedValueOnce(null);
  cache.set.mockResolvedValue('OK');
  vi.stubGlobal('fetch', fetcher);
  const original = await fetchRssFeed(source);
  cache.get.mockResolvedValue(cache.set.mock.calls[0][1]);
  expect(await fetchRssFeed(source)).toEqual(original);
  expect(fetcher.mock.calls[1][1].headers['If-None-Match']).toBe('"v1"');
  const [corrected] = await fetchRssFeed(source);
  expect(corrected.canonicalUrl).toBe(original[0].canonicalUrl);
  expect(corrected.publishedAt).toBe(original[0].publishedAt);
  expect(corrected.summary).toBe('Corrected market report');
});
