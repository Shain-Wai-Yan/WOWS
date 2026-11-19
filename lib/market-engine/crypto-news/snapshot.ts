import type { NormalizedCryptoNews, NewsCategory, NewsSentiment } from './types.ts';
import { decodeNewsPayload } from '../../news/snapshot-codec.ts';

export interface CryptoNewsSnapshot {
  version: 1;
  publishedAt: number;
  articles: NormalizedCryptoNews[];
}
export const MAX_CRYPTO_ARTICLES = 600;
const categories = new Set(['MACRO', 'CRYPTO_POLICY', 'MARKET_STRUCTURE', 'ASSET', 'GENERAL']);
const sentiments = new Set(['bullish', 'bearish', 'neutral']);
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const asset = (value: unknown): value is string => typeof value === 'string' && /^[A-Z0-9]{1,32}$/.test(value);
const timestamp = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const url = (value: unknown): value is string => {
  if (!text(value, 4096)) return false;
  try { const parsed = new URL(value); return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password; }
  catch { return false; }
};

/** Rebuild public fields explicitly; never persist or reuse user mention counts. */
export function parseCryptoSnapshot(raw: unknown): CryptoNewsSnapshot | null {
  try {
    if (typeof raw === 'string' && Buffer.byteLength(raw, 'utf8') > 750_000) return null;
    const input: unknown = typeof raw === 'string' ? JSON.parse(decodeNewsPayload(raw)) : raw;
    if (Buffer.byteLength(JSON.stringify(input), 'utf8') > 750_000) return null;
    if (!record(input) || input.version !== 1 || !timestamp(input.publishedAt)
      || !Array.isArray(input.articles) || input.articles.length > MAX_CRYPTO_ARTICLES) return null;
    const articles: NormalizedCryptoNews[] = [];
    for (const item of input.articles) {
      if (!record(item) || !text(item.id, 128) || !item.id || !text(item.title, 300) || !item.title
        || !text(item.summary, 300) || !url(item.url) || !text(item.source, 80)
        || !timestamp(item.publishedAt) || (item.primaryAsset !== null && !asset(item.primaryAsset))
        || !Array.isArray(item.relatedAssets) || item.relatedAssets.length > 50 || !item.relatedAssets.every(asset)
        || !Array.isArray(item.categories) || item.categories.length > 5 || !item.categories.every((c: unknown) => typeof c === 'string' && categories.has(c))
        || !sentiments.has(String(item.sentiment)) || typeof item.sentimentScore !== 'number' || !Number.isFinite(item.sentimentScore)
        || !Number.isInteger(item.clusterSize) || Number(item.clusterSize) < 1
        || !Array.isArray(item.sources) || !item.sources.length || item.sources.length > 50) return null;
      const sources = [];
      for (const source of item.sources) {
        if (!record(source) || !text(source.source, 80) || !url(source.url) || !timestamp(source.publishedAt)) return null;
        sources.push({ source: source.source, url: source.url, publishedAt: source.publishedAt });
      }
      articles.push({
        id: item.id, title: item.title, summary: item.summary, url: item.url,
        source: item.source, publishedAt: item.publishedAt,
        primaryAsset: item.primaryAsset as string | null, relatedAssets: [...item.relatedAssets],
        categories: [...item.categories] as NewsCategory[], sentiment: item.sentiment as NewsSentiment,
        sentimentScore: item.sentimentScore, sources, clusterSize: Number(item.clusterSize),
        ...(url(item.imageUrl) ? { imageUrl: item.imageUrl } : {}),
      });
    }
    return { version: 1, publishedAt: input.publishedAt, articles };
  } catch { return null; }
}
