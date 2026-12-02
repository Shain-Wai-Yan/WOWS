import { createHash } from 'node:crypto';
import { enforcedNewsMode } from '../../cost-control/runtime.ts';
import { fetchFinnhubCryptoNews } from './adapters/finnhub-adapter.ts';
import { fetchPublisherFeeds } from './adapters/publisher-feed-adapter.ts';
import { normalizeRawItem, generateArticleId, type NormalizedIntermediate } from './normalizer.ts';
import { deduplicateAndClusterArticles } from './clusterer.ts';
import { MAX_CRYPTO_ARTICLES, type CryptoNewsSnapshot } from './snapshot.ts';
import type { NormalizedCryptoNews } from './types.ts';
import type { FeedCache } from '../../news/ingestion/feed-cache.ts';
import { publishCryptoNewsSnapshot, readCryptoNewsSnapshot } from './storage.ts';

let inflight: Promise<{ published: boolean; count: number }> | undefined;
let lastClusterCache: {
  boundedDigest: string;
  articles: NormalizedCryptoNews[];
} | null = null;

function hashCandidateInputs(bounded: NormalizedIntermediate[]): string {
  const hash = createHash('sha256');
  for (const item of bounded) {
    hash.update(
      JSON.stringify([
        item.id,
        item.canonicalUrl,
        item.title,
        item.summary,
        item.source,
        item.publishedAt,
        item.rawSymbols ?? [],
        item.imageUrl ?? '',
      ]),
    );
  }
  return hash.digest('hex');
}

/** Explicit worker operation; no route or UI query imports this module. */
export async function refreshCryptoNewsSnapshot(options: { signal?: AbortSignal; feedCache?: FeedCache } = {}) {
  if (process.env.VERCEL) throw new Error('Crypto news collection cannot execute on Vercel');
  if (enforcedNewsMode() === 'off') return { published: false, count: 0 };
  if (!process.env.TURSO_DATABASE_URL) throw new Error('Crypto news collection requires durable storage configuration');
  if (inflight) return inflight;
  const signal = options.signal ?? AbortSignal.timeout(20_000);
  inflight = (async () => {
    signal.throwIfAborted();
    const previous = await readCryptoNewsSnapshot({ durableOnly: true });
    signal.throwIfAborted();
    const [finnhub, publishers] = await Promise.all([
      fetchFinnhubCryptoNews(undefined, signal), fetchPublisherFeeds(signal, options.feedCache),
    ]);
    signal.throwIfAborted();
    const incoming = [...finnhub, ...publishers].map(normalizeRawItem)
      .filter((item) => item.title && item.canonicalUrl);
    if (!incoming.length) return { published: false, count: 0 };

    // Restore the archive across cold starts without a second raw-item table.
    // Prior cluster sources retain their original URL and publication date.
    const candidates = new Map<string, NormalizedIntermediate>();
    for (const article of previous?.articles ?? []) {
      for (const source of article.sources) {
        candidates.set(source.url, {
          id: generateArticleId(source.url, article.title), title: article.title,
          summary: article.summary, source: source.source, url: source.url, canonicalUrl: source.url,
          publishedAt: source.publishedAt, rawSymbols: article.relatedAssets, imageUrl: article.imageUrl,
        });
      }
    }
    for (const item of incoming) candidates.set(item.canonicalUrl, item);
    const bounded = [...candidates.values()].sort((a, b) => b.publishedAt - a.publishedAt).slice(0, MAX_CRYPTO_ARTICLES);
    const boundedDigest = hashCandidateInputs(bounded);
    const articles = previous && lastClusterCache?.boundedDigest === boundedDigest
      ? [...lastClusterCache.articles]
      : deduplicateAndClusterArticles(bounded);
    const snapshot: CryptoNewsSnapshot = { version: 1, publishedAt: Date.now(), articles };
    while (Buffer.byteLength(JSON.stringify(snapshot), 'utf8') > 750_000 && articles.length) articles.pop();
    if (!articles.length) throw new Error('Crypto snapshot could not fit its storage budget');
    signal.throwIfAborted();
    const changed = await publishCryptoNewsSnapshot(snapshot);
    lastClusterCache = { boundedDigest, articles: [...snapshot.articles] };
    console.info(`[crypto-news-refresh] snapshot checked articles=${articles.length} changed=${changed} payloadBytes=${Buffer.byteLength(JSON.stringify(snapshot))}`);
    return { published: true, count: articles.length };
  })();
  try { return await inflight; }
  finally { inflight = undefined; }
}
