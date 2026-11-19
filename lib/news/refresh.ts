import { collectAndClusterNews } from './aggregator.ts';
import { setCachedStories } from './storage/redis-cache.ts';
import { writeNewsSnapshot } from './storage/turso-store.ts';
import { enforcedNewsMode } from '../cost-control/runtime.ts';
import type { FeedCache } from './ingestion/feed-cache.ts';

/** Worker operation. Never import this module from a public news read path. */
export async function refreshNewsSnapshot(options: { signal?: AbortSignal; feedCache?: FeedCache } = {}) {
  if (process.env.VERCEL) throw new Error('News collection cannot execute on Vercel');
  if (enforcedNewsMode() === 'off') return { published: false, count: 0 };
  const signal = options.signal ?? AbortSignal.timeout(30_000);
  signal.throwIfAborted();
  const stories = (await collectAndClusterNews({ signal, enrich: false, respectSourceIntervals: true,
    ...(options.feedCache ? { feedCache: options.feedCache } : {}) })).slice(0, 1000);
  // Abort network work, rather than racing a timer and abandoning a live collector.
  signal.throwIfAborted();
  if (!stories.length) {
    console.warn('[news-refresh] empty collection; preserving last successful snapshot');
    return { published: false, count: 0 };
  }
  const changed = await writeNewsSnapshot(stories);
  // Durable publication must succeed first; Redis is a disposable read cache.
  await setCachedStories(stories, 3600, changed === false);
  console.info(`[news-refresh] snapshot checked stories=${stories.length} changed=${changed !== false} payloadBytes=${Buffer.byteLength(JSON.stringify(stories))}`);
  return { published: true, count: stories.length };
}
