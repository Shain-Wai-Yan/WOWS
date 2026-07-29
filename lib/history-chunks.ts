/**
 * Splitting a history window into provider-sized requests.
 *
 * Yahoo caps 1-minute history at 8 days per request and errors past that rather
 * than truncating, so a wider window has to be fetched in pieces. This is the
 * only resolution where splitting helps: upstream latency is per-request rather
 * than per-byte, so for everything else one wide call is both faster and simpler
 * (measured: five parallel 5-year chunks took 732ms against 345ms for a single
 * 25-year call, because Yahoo queues concurrent requests from one client).
 *
 * Kept out of the route so the boundary arithmetic can be tested directly — an
 * off-by-one here shows up as a silent one-bar gap in the middle of a chart.
 */

/** Yahoo allows 8 days of 1m per request; 7 leaves room for clock skew. */
export const YAHOO_1M_MAX_SPAN = 7 * 24 * 3600;

/** Past four in flight, Yahoo's own queuing cancels out the parallelism. */
export const MAX_PARALLEL_CHUNKS = 4;

/** UDF spells one-minute as '1'; '1M' is monthly, so an exact match is required. */
export function isOneMinute(resolution: string): boolean {
  return resolution === '1';
}

/**
 * Splits `[from, to]` into newest-first spans of at most `maxSpan` seconds.
 *
 * Newest first because that is the order the data matters in: if the window
 * reaches past the provider's retention limit, the useful bars are at the recent
 * end and the caller can stop as soon as a batch comes back empty.
 *
 * Boundaries are shared rather than gapped — each span ends exactly where the
 * next begins — because a provider that treats its range as inclusive would
 * otherwise drop the bar that lands on the seam. The duplicate that a shared
 * boundary can produce is removed by `normalizeBars`, which dedupes by time; a
 * missing bar could not be recovered at all.
 */
export function chunkSpans(from: number, to: number, maxSpan = YAHOO_1M_MAX_SPAN): [number, number][] {
  if (!(maxSpan > 0) || !(to > from)) return [];
  const spans: [number, number][] = [];
  for (let start = to; start > from; start -= maxSpan) {
    spans.push([Math.max(from, start - maxSpan), start]);
  }
  return spans;
}
