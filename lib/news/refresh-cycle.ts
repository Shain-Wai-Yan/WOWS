import { refreshNewsSnapshot } from './refresh.ts';
import { refreshCryptoNewsSnapshot } from '../market-engine/crypto-news/refresh.ts';
import { createFeedCache } from './ingestion/feed-cache.ts';

/** Both pipelines share one schedule and one durable step. Each keeps last-good data. */
export async function refreshNewsCycle() {
  const feedCache = createFeedCache();
  const [market, crypto] = await Promise.allSettled([refreshNewsSnapshot({ feedCache }), refreshCryptoNewsSnapshot({ feedCache })]);
  // Let both pipelines finish/persist before propagating a failure for bounded retry.
  if (market.status === 'rejected' || crypto.status === 'rejected') {
    throw new Error('News refresh cycle failed; successful pipeline snapshots were preserved');
  }
  return { market: market.value, crypto: crypto.value };
}
