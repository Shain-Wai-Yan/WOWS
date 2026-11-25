import type { RawNewsItem } from '../types.ts';
import { readBoundedResponseText } from '../../../news/ingestion/bounded-response.ts';

interface FinnhubRawItem {
  id?: number | string;
  category?: string;
  datetime?: number;
  headline?: string;
  image?: string;
  related?: string;
  source?: string;
  summary?: string;
  url?: string;
}

const FINNHUB_BASE = 'https://finnhub.io/api/v1';

export async function fetchFinnhubCryptoNews(apiKey?: string, signal?: AbortSignal): Promise<RawNewsItem[]> {
  const token =
    apiKey ||
    process.env.FINNHUB_API_KEY ||
    process.env.NEXT_PUBLIC_FINNHUB_API_KEY;

  if (!token || signal?.aborted) return [];

  const results: RawNewsItem[] = [];

  // Fetch both crypto category and general market/macro category in parallel
  const categories = ['crypto', 'general'] as const;

  await Promise.all(
    categories.map(async (cat) => {
      try {
        const url = `${FINNHUB_BASE}/news?category=${cat}`;
        const res = await fetch(url, {
          next: { revalidate: 180 }, // Next.js ISR cache 3 mins
          headers: { Accept: 'application/json', 'X-Finnhub-Token': token },
          signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(6000)]) : AbortSignal.timeout(6000),
        });

        if (!res.ok) return;
        const data: FinnhubRawItem[] = JSON.parse(await readBoundedResponseText(res, 2 * 1024 * 1024));
        if (!Array.isArray(data)) return;

        for (const item of data.slice(0, 100)) {
          if (!item || typeof item.headline !== 'string' || typeof item.url !== 'string' || !item.headline || !item.url) continue;

          // Convert unix seconds to milliseconds
          const publishedAt = item.datetime
            ? item.datetime * 1000
            : Date.now();

          results.push({
            id: item.id ? `finnhub-${item.id}` : undefined,
            provider: 'finnhub',
            title: item.headline.trim(),
            summary: typeof item.summary === 'string' ? item.summary.trim() : '',
            url: item.url.trim(),
            publishedAt,
            source: typeof item.source === 'string' ? item.source.trim() : 'Finnhub News',
            rawCategories: [cat],
            rawSymbols: typeof item.related === 'string' ? item.related.split(',').slice(0, 50).map((s) => s.trim()) : [],
            imageUrl: typeof item.image === 'string' ? item.image : undefined,
          });
        }
      } catch {
        // Provider errors may contain request details; log only the category.
        console.warn(`[FinnhubAdapter] Failed to fetch category=${cat}`);
      }
    })
  );

  return results;
}
