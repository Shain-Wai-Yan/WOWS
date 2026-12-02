import { XMLParser } from 'fast-xml-parser';
import type { NewsArticle, NewsSourceConfig } from '../types.ts';
import { normalizeUrl, generateArticleId } from '../dedup.ts';
import { recordSourceSuccess, recordSourceFailure, shouldSkipSource } from '../source-health.ts';
import {
  DEFAULT_RSS_ACCEPT,
  DEFAULT_RSS_USER_AGENT,
  fetchConditionalFeed,
  type ConditionalValidators,
} from './conditional-feed.ts';
import type { FeedCache } from './feed-cache.ts';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  trimValues: true,
  parseTagValue: false,
});

const MAX_FEED_BYTES = 2 * 1024 * 1024;
const MAX_FEED_ITEMS = 100;
type CachedFeed = ConditionalValidators & { articles: NewsArticle[] };

import { decodeHtmlEntities, isMeaningfulHeadline } from '../html-decode.ts';

/**
 * Strips HTML tags, CDATA artifacts, decodes all HTML entities, and normalizes excess whitespace.
 */
function cleanText(raw?: string): string {
  if (!raw) return '';
  const withoutTags = raw
    .replace(/<!\[CDATA\[(.*?)\]\]>/gis, '$1')
    .replace(/<[^>]*>/g, ' ');
  return decodeHtmlEntities(withoutTags)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strict English filter to prevent foreign language spam from polluting the feed.
 */
function isEnglishArticle(headline: string, summary: string, item: Record<string, unknown>): boolean {
  const lang = String(item.language || item['dc:language'] || '').toLowerCase();
  if (lang && !lang.startsWith('en')) {
    return false;
  }

  const combined = `${headline} ${summary}`.toLowerCase();
  if (!combined.trim()) return false;

  // Reject articles containing non-English patterns
  const foreignStopWords = /\b(und|der|die|das|im|von|mit|für|nicht|einer|eine|ein|marca|un|una|con|para|por|dans|avec|pour|sur|les|des|del|della|degli|delle)\b/i;
  const words = combined.split(/\s+/);
  const foreignCount = words.filter((w) => foreignStopWords.test(w)).length;
  if (foreignCount >= 2) {
    return false;
  }

  const asciiCount = (combined.match(/[\x20-\x7E]/g) || []).length;
  return asciiCount / combined.length >= 0.85;
}

/**
 * Parses publication date from various RSS/Atom formats into Unix epoch ms.
 */
function parsePublishedAt(raw?: string): number {
  if (!raw) return Date.now();
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

/**
 * Extracts enclosure or media image from an XML item.
 */
function extractImage(item: Record<string, unknown>): string | undefined {
  if (item.enclosure && typeof item.enclosure === 'object') {
    const enc = item.enclosure as Record<string, unknown>;
    const encUrl = typeof enc['@_url'] === 'string' ? enc['@_url'] : undefined;
    const encType = typeof enc['@_type'] === 'string' ? enc['@_type'] : undefined;
    if (encUrl && (!encType || encType.startsWith('image/'))) {
      return encUrl;
    }
  }

  const mediaContent = Array.isArray(item['media:content']) ? item['media:content'][0] : item['media:content'];
  if (mediaContent && mediaContent['@_url']) {
    return mediaContent['@_url'];
  }

  const mediaThumbnail = Array.isArray(item['media:thumbnail']) ? item['media:thumbnail'][0] : item['media:thumbnail'];
  if (mediaThumbnail && mediaThumbnail['@_url']) {
    return mediaThumbnail['@_url'];
  }

  const getTextField = (val: unknown): string => {
    if (typeof val === 'string') return val;
    if (val && typeof val === 'object' && '#text' in val) {
      return String((val as { '#text': unknown })['#text'] || '');
    }
    return '';
  };

  // Fallback: check for <img src="..." in description or content:encoded
  const rawHtml =
    getTextField(item['content:encoded']) ||
    getTextField(item.description) ||
    getTextField(item.summary);
  const match = rawHtml.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  if (match && match[1]) {
    return match[1];
  }

  return undefined;
}

/**
 * Fetches and parses a single RSS or Atom news feed.
 */
export async function fetchRssFeed(source: NewsSourceConfig, signal?: AbortSignal, feedCache?: FeedCache): Promise<NewsArticle[]> {
  if (signal?.aborted) return [];
  if (shouldSkipSource(source.id)) {
    return [];
  }

  const startTime = Date.now();
  try {
    const isSecSource = source.url.includes('sec.gov');
    const secUserAgent = process.env.SEC_USER_AGENT || 'WOWSTerminal/1.0 (regulatory-ingest@wows.finance)';
    const userAgent = isSecSource ? secUserAgent : DEFAULT_RSS_USER_AGENT;

    const key = `wows:rss:conditional:v1:${encodeURIComponent(source.url)}`;
    const requestSignal = signal
      ? AbortSignal.any([signal, AbortSignal.timeout(source.timeoutMs || 8000)])
      : AbortSignal.timeout(source.timeoutMs || 8000);
    const feedResult = await fetchConditionalFeed<CachedFeed>({
      sourceId: source.id,
      url: source.url,
      redisKey: key,
      feedCache,
      headers: {
        'User-Agent': userAgent,
        Accept: DEFAULT_RSS_ACCEPT,
      },
      signal: requestSignal,
      fetchInit: { cache: 'no-store' },
      maxBytes: MAX_FEED_BYTES,
      sizeLimitMessage: 'RSS feed exceeds size limit',
      upstreamTimeoutMs: Math.max(source.timeoutMs || 8000, 8000),
      validateCached: (stored): stored is CachedFeed => {
        if (!stored || typeof stored !== 'object') return false;
        const candidate = stored as CachedFeed;
        return (
          Array.isArray(candidate.articles) &&
          candidate.articles.length <= MAX_FEED_ITEMS &&
          candidate.articles.every((article) => typeof article?.headline === 'string' && article.sourceId === source.id)
        );
      },
    });
    if (feedResult.cached) {
      recordSourceSuccess(source.id, Date.now() - startTime);
      return feedResult.cached.articles;
    }
    const xmlText = feedResult.xmlText ?? '';
    signal?.throwIfAborted();
    if (Buffer.byteLength(xmlText, 'utf8') > MAX_FEED_BYTES) throw new Error('RSS feed exceeds size limit');
    const parsed = parser.parse(xmlText);
    const latency = Date.now() - startTime;
    recordSourceSuccess(source.id, latency);

    const articles: NewsArticle[] = [];

    // Support standard RSS 2.0 (<rss><channel><item>...)
    const rssItems = parsed?.rss?.channel?.item;
    // Support Atom (<feed><entry>...)
    const atomEntries = parsed?.feed?.entry;

    const rawList = Array.isArray(rssItems)
      ? rssItems
      : rssItems
      ? [rssItems]
      : Array.isArray(atomEntries)
      ? atomEntries
      : atomEntries
      ? [atomEntries]
      : [];

    const now = Date.now();

    for (const item of rawList.slice(0, MAX_FEED_ITEMS)) {
      const rawHeadline = item.title?.['#text'] || item.title || '';
      const headline = cleanText(rawHeadline);
      if (!isMeaningfulHeadline(headline)) {
        continue;
      }

      let rawLink = '';
      if (Array.isArray(item.link)) {
        const alt = item.link.find((l: unknown) => {
          const linkObj = l as Record<string, unknown> | null;
          return linkObj?.['@_rel'] === 'alternate' || !linkObj?.['@_rel'];
        }) as Record<string, unknown> | undefined;
        const firstLink = item.link[0] as Record<string, unknown> | undefined;
        rawLink = String(alt?.['@_href'] || firstLink?.['@_href'] || '');
      } else if (item.link && typeof item.link === 'object') {
        rawLink = item.link['@_href'] || item.link['#text'] || '';
      } else if (typeof item.link === 'string') {
        rawLink = item.link;
      } else {
        rawLink = item.guid?.['#text'] || item.guid || '';
      }
      const link = typeof rawLink === 'string' ? rawLink.trim() : '';
      const canonicalUrl = normalizeUrl(link);
      const id = generateArticleId(canonicalUrl, headline);

      const rawSummary =
        item.description?.['#text'] ||
        item.description ||
        item.summary?.['#text'] ||
        item.summary ||
        item['content:encoded']?.['#text'] ||
        item['content:encoded'] ||
        '';
      const summary = cleanText(rawSummary).slice(0, 450);

      const publishedAt = parsePublishedAt(item.pubDate || item.published || item.updated);
      const imageUrl = extractImage(item);

      if (!isEnglishArticle(headline, summary, item)) {
        continue;
      }

      articles.push({
        id,
        headline,
        summary: summary || headline,
        sourceId: source.id,
        sourceName: source.name,
        sourceTier: source.tier,
        url: link || canonicalUrl,
        canonicalUrl,
        publishedAt,
        fetchedAt: now,
        imageUrl,
        tickers: [],
        entities: [],
        rawCategory: source.category,
      });
    }

    if (articles.length) {
      await feedResult.save((validators) => ({ ...validators, articles }));
    }
    return articles;
  } catch (err) {
    recordSourceFailure(source.id, err);
    return [];
  }
}
