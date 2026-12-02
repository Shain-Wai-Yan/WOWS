import type { RawNewsItem } from '../types.ts';
import {
  DEFAULT_RSS_ACCEPT,
  DEFAULT_RSS_USER_AGENT,
  fetchConditionalFeed,
  type ConditionalValidators,
} from '../../../news/ingestion/conditional-feed.ts';
import type { FeedCache } from '../../../news/ingestion/feed-cache.ts';

interface FeedTarget {
  name: string;
  url: string;
  /** Broad business feeds are filtered before they enter the crypto archive. */
  cryptoOnly?: boolean;
}

const PUBLISHER_FEEDS: FeedTarget[] = [
  { name: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
  { name: 'Decrypt', url: 'https://decrypt.co/feed' },
  { name: 'CoinDesk', url: 'https://www.coindesk.com/arc/outboundfeeds/rss/' },
  { name: 'Blockworks', url: 'https://blockworks.co/feed' },
  { name: 'Ad Hoc News', url: 'https://www.ad-hoc-news.de/rss/boerse.xml', cryptoOnly: true },
];

const MAX_FEED_BYTES = 1_500_000;
const MAX_ITEMS_PER_FEED = 60;
const CRYPTO_TOPIC_PATTERN = /\b(bitcoin|btc|ethereum|ether|eth|crypto(?:currency|currencies)?|blockchain|stablecoin|tokeni[sz]ation|altcoin|defi|web3|solana|xrp|dogecoin|cardano|binance|coinbase|kraken|digital assets?)\b/i;

function cleanXmlText(text: string): string {
  return text
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '') // strip any residual HTML tags
    .trim();
}

export function parseRssXml(xml: string, publisherName: string, cryptoOnly = false): RawNewsItem[] {
  const items: RawNewsItem[] = [];
  const itemBlocks = [
    ...(xml.match(/<item[\s\S]*?<\/item>/gi) ?? []),
    ...(xml.match(/<entry[\s\S]*?<\/entry>/gi) ?? []),
  ].slice(0, MAX_ITEMS_PER_FEED);

  for (const block of itemBlocks) {
    const titleMatch = block.match(/<title[\s\S]*?>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)
      || block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i)
      || block.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i);
    const descMatch = block.match(/<(?:description|summary|content)(?:\s[^>]*)?>([\s\S]*?)<\/(?:description|summary|content)>/i);
    const dateMatch = block.match(/<(?:pubDate|dc:date|published|updated)(?:\s[^>]*)?>([\s\S]*?)<\/(?:pubDate|dc:date|published|updated)>/i);

    if (!titleMatch || !linkMatch) continue;

    const rawTitle = cleanXmlText(titleMatch[1]);
    const rawLink = cleanXmlText(linkMatch[1]);
    const rawDesc = descMatch ? cleanXmlText(descMatch[1]) : '';

    if (!rawTitle || !rawLink) continue;
    if (cryptoOnly && !CRYPTO_TOPIC_PATTERN.test(`${rawTitle} ${rawDesc}`)) continue;

    let publishedAt = Date.now();
    if (dateMatch) {
      const parsed = Date.parse(cleanXmlText(dateMatch[1]));
      if (!isNaN(parsed)) publishedAt = parsed;
    }

    // Extract hero image from enclosure, media:content, media:thumbnail, or img tag
    const imageMatch =
      block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*>/i)
      || block.match(/<media:content[^>]+url=["']([^"']+)["'][^>]*>/i)
      || block.match(/<media:thumbnail[^>]+url=["']([^"']+)["'][^>]*>/i)
      || block.match(/<image>[\s\S]*?<url>([\s\S]*?)<\/url>[\s\S]*?<\/image>/i)
      || (descMatch && descMatch[1].match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i));

    const rawImg = imageMatch ? imageMatch[1].trim() : undefined;
    const imageUrl = rawImg && /^https?:\/\//i.test(rawImg) ? rawImg : undefined;

    items.push({
      provider: 'publisher_feed',
      title: rawTitle,
      summary: rawDesc.slice(0, 300),
      url: rawLink,
      publishedAt,
      source: publisherName,
      imageUrl,
    });
  }

  return items;
}

const PUBLISHER_SOURCE_IDS: Record<string, string> = {
  Cointelegraph: 'cointelegraph',
  Decrypt: 'decrypt',
  CoinDesk: 'coindesk',
  Blockworks: 'blockworks',
  'Ad Hoc News': 'ad-hoc-news',
};

type CachedCryptoFeed = ConditionalValidators & { items: RawNewsItem[] };

function isValidCryptoCache(sourceName: string, stored: unknown): stored is CachedCryptoFeed {
  if (!stored || typeof stored !== 'object') return false;
  const candidate = stored as CachedCryptoFeed;
  return (
    Array.isArray(candidate.items) &&
    candidate.items.every(
      (item) =>
        item &&
        typeof item.title === 'string' &&
        typeof item.url === 'string' &&
        typeof item.publishedAt === 'number' &&
        item.source === sourceName,
    )
  );
}

export async function fetchPublisherFeeds(signal?: AbortSignal, feedCache?: FeedCache): Promise<RawNewsItem[]> {
  const results: RawNewsItem[] = [];

  await Promise.all(
    PUBLISHER_FEEDS.map(async (feed) => {
      if (signal?.aborted) return;
      try {
        const sourceId = PUBLISHER_SOURCE_IDS[feed.name] ?? feed.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const requestSignal = signal
          ? AbortSignal.any([signal, AbortSignal.timeout(6000)])
          : AbortSignal.timeout(6000);
        const result = await fetchConditionalFeed<CachedCryptoFeed>({
          sourceId,
          url: feed.url,
          redisKey: `wows:crypto-rss:conditional:v1:${encodeURIComponent(feed.url)}`,
          feedCache,
          headers: {
            'User-Agent': DEFAULT_RSS_USER_AGENT,
            Accept: DEFAULT_RSS_ACCEPT,
          },
          signal: requestSignal,
          fetchInit: { cache: 'no-store' },
          maxBytes: MAX_FEED_BYTES,
          sizeLimitMessage: 'Publisher feed exceeds size limit',
          validateCached: (stored): stored is CachedCryptoFeed => isValidCryptoCache(feed.name, stored),
        });
        if (result.cached) {
          results.push(...result.cached.items);
          return;
        }
        const xml = result.xmlText ?? '';
        signal?.throwIfAborted();
        if (Buffer.byteLength(xml, 'utf8') > MAX_FEED_BYTES) throw new Error('Publisher feed exceeds size limit');
        const parsed = parseRssXml(xml, feed.name, feed.cryptoOnly);
        results.push(...parsed);
        if (parsed.length) {
          await result.save((validators) => ({ ...validators, items: parsed }));
        }
      } catch (err) {
        console.warn(`[PublisherFeedAdapter] Error fetching ${feed.name}:`, err instanceof Error ? err.message : err);
      }
    })
  );

  return results;
}
