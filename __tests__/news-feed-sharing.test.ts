import { afterEach, expect, it, vi } from 'vitest';
import { fetchRssFeed } from '../lib/news/ingestion/rss-fetcher.ts';
import { fetchPublisherFeeds } from '../lib/market-engine/crypto-news/adapters/publisher-feed-adapter.ts';
import { NEWS_SOURCES } from '../lib/news/sources.ts';
afterEach(() => vi.unstubAllGlobals());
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
