/** One refresh cycle only; never share authenticated requests or user data. */
export type FeedCache = Map<string, Promise<string>>;

export function fetchFeedOnce(cache: FeedCache | undefined, url: string, load: () => Promise<string>): Promise<string> {
  const pending = cache?.get(url);
  if (pending) return pending;
  const result = load();
  if (cache && cache.size < 100) cache.set(url, result);
  return result;
}
