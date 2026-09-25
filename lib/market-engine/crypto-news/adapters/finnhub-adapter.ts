import type { RawNewsItem } from '../types.ts';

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

export async function fetchFinnhubCryptoNews(apiKey?: string): Promise<RawNewsItem[]> {
  const token =
    apiKey ||
    process.env.FINNHUB_API_KEY ||
    process.env.NEXT_PUBLIC_FINNHUB_API_KEY;

  if (!token) return [];

  const results: RawNewsItem[] = [];

  // Fetch both crypto category and general market/macro category in parallel
  const categories = ['crypto', 'general'] as const;

  await Promise.all(
    categories.map(async (cat) => {
      try {
        const url = `${FINNHUB_BASE}/news?category=${cat}&token=${token}`;
        const res = await fetch(url, {
          next: { revalidate: 180 }, // Next.js ISR cache 3 mins
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(6000),
        });

        if (!res.ok) return;
        const data: FinnhubRawItem[] = await res.json();
        if (!Array.isArray(data)) return;

        for (const item of data) {
          if (!item.headline || !item.url) continue;

          // Convert unix seconds to milliseconds
          const publishedAt = item.datetime
            ? item.datetime * 1000
            : Date.now();

          results.push({
            id: item.id ? `finnhub-${item.id}` : undefined,
            provider: 'finnhub',
            title: item.headline.trim(),
            summary: item.summary ? item.summary.trim() : '',
            url: item.url.trim(),
            publishedAt,
            source: item.source ? item.source.trim() : 'Finnhub News',
            rawCategories: [cat],
            rawSymbols: item.related ? item.related.split(',').map((s) => s.trim()) : [],
            imageUrl: item.image,
          });
        }
      } catch (err) {
        console.warn(`[FinnhubAdapter] Failed to fetch category=${cat}:`, err instanceof Error ? err.message : err);
      }
    })
  );

  return results;
}
