/** One refresh cycle only; never share authenticated requests or user data. */
export type FeedCache = object;

export interface SharedFeedResult {
  status: 304 | 200;
  xmlText: string | null;
  etag?: string;
  lastModified?: string;
}

const cycleFeedCache = new WeakMap<FeedCache, Map<string, Promise<SharedFeedResult>>>();

export function createFeedCache(): FeedCache {
  return new Map<string, Promise<SharedFeedResult>>();
}

export function fetchFeedResultOnce(
  cache: FeedCache | undefined,
  key: string,
  load: () => Promise<SharedFeedResult>,
): Promise<SharedFeedResult> {
  if (!cache) return load();
  let flights = cycleFeedCache.get(cache);
  if (!flights) {
    flights = new Map();
    cycleFeedCache.set(cache, flights);
  }
  const pending = flights.get(key);
  if (pending) return pending;
  const result = load();
  if (flights.size < 100) flights.set(key, result);
  return result;
}
