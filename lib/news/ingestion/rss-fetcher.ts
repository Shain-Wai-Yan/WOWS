import { XMLParser } from 'fast-xml-parser';
import type { NewsArticle, NewsSourceConfig } from '../types.ts';
import { normalizeUrl, generateArticleId } from '../dedup.ts';
import { recordSourceSuccess, recordSourceFailure, shouldSkipSource } from '../source-health.ts';
import { getRedis } from '../../redis/client.ts';
import { fetchFeedOnce, type FeedCache } from './feed-cache.ts';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  trimValues: true,
  parseTagValue: false,
});

const MAX_FEED_BYTES = 2 * 1024 * 1024;
const MAX_FEED_ITEMS = 100;
const CONDITIONAL_CACHE_SECONDS = 6 * 3600;
type CachedFeed = { etag?: string; lastModified?: string; articles: NewsArticle[] };

async function readBoundedFeed(response: Response): Promise<string> {
  if (Number(response.headers?.get('content-length')) > MAX_FEED_BYTES) {
    await response.body?.cancel();
    throw new Error('RSS feed exceeds size limit');
  }
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_FEED_BYTES) throw new Error('RSS feed exceeds size limit');
    return text;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_FEED_BYTES) {
        await reader.cancel();
        throw new Error('RSS feed exceeds size limit');
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally { reader.releaseLock(); }
}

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
    const defaultUserAgent = 'Mozilla/5.0 (compatible; WOWSTerminal/1.0; +https://wows.finance)';
    const secUserAgent = process.env.SEC_USER_AGENT || 'WOWSTerminal/1.0 (regulatory-ingest@wows.finance)';
    const userAgent = isSecSource ? secUserAgent : defaultUserAgent;

    const pilot = (process.env.NEWS_CONDITIONAL_RSS_SOURCE_IDS ?? '').split(',').map(id => id.trim()).includes(source.id);
    const redis = pilot ? getRedis() : null;
    const key = `wows:rss:conditional:v1:${encodeURIComponent(source.url)}`;
    const requestSignal = signal
      ? AbortSignal.any([signal, AbortSignal.timeout(source.timeoutMs || 8000)])
      : AbortSignal.timeout(source.timeoutMs || 8000);
    const request = (validators?: CachedFeed | null) => fetch(source.url, {
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/rss+xml, application/xml, text/xml, application/atom+xml, */*',
        ...(validators?.etag ? { 'If-None-Match': validators.etag } : {}),
        ...(validators?.lastModified ? { 'If-Modified-Since': validators.lastModified } : {}),
      },
      signal: requestSignal,
      cache: 'no-store',
    });
    let validators: Omit<CachedFeed, 'articles'> | undefined;
    async function readXml(response: Response) {
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      return readBoundedFeed(response);
    }
    let xmlText: string;
    if (redis) {
      const stored = await redis.get<CachedFeed>(key).catch(() => null);
      const cached = stored && Array.isArray(stored.articles) && stored.articles.length <= MAX_FEED_ITEMS &&
        stored.articles.every(article => typeof article?.headline === 'string' && article.sourceId === source.id) ? stored : null;
      requestSignal.throwIfAborted();
      let response = await request(cached);
      if (response.status === 304 && cached) {
        recordSourceSuccess(source.id, Date.now() - startTime);
        return cached.articles;
      }
      if (response.status === 304) response = await request();
      const etag = response.headers.get('etag') || undefined;
      const lastModified = response.headers.get('last-modified') || undefined;
      if (etag || lastModified) validators = { etag, lastModified };
      xmlText = await readXml(response);
    } else {
      xmlText = await fetchFeedOnce(feedCache, source.url, async () => readXml(await request()));
    }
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

    if (redis && validators && articles.length) {
      await redis.set(key, { ...validators, articles }, { ex: CONDITIONAL_CACHE_SECONDS }).catch(() => undefined);
    }
    return articles;
  } catch (err) {
    recordSourceFailure(source.id, err);
    return [];
  }
}
