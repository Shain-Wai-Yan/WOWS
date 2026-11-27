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

/**
 * This is a backstop, not the public request limit. A route bug must not turn
 * an unbounded user-supplied date range into an unbounded allocation here.
 */
export const MAX_HISTORY_CHUNKS = 8;

const DAY = 24 * 3600;
const FUTURE_TOLERANCE_SECONDS = 5 * 60;
const RECENT_HISTORY_SECONDS = 2 * DAY;

export function isHistoricalRange(to: number, now = Math.floor(Date.now() / 1000)): boolean {
  return to < now - RECENT_HISTORY_SECONDS;
}

/** Daily bars use UTC session dates. Align completed ranges for CDN reuse. */
export function alignDailyHistoryWindow(from: number, to: number): [number, number] {
  const end = Math.ceil(to / DAY) * DAY;
  const start = Math.floor(from / DAY) * DAY;
  if (!isHistoricalRange(end) || end - start > MAX_WINDOW_SECONDS.D) return [from, to];
  return [start, end];
}

/** Maximum request windows, selected to match the retention of each interval. */
const MAX_WINDOW_SECONDS: Record<string, number> = {
  '1': 30 * DAY,
  '5': 60 * DAY,
  '15': 60 * DAY,
  '30': 60 * DAY,
  '60': 60 * DAY,
  D: 50 * 366 * DAY,
  '1D': 50 * 366 * DAY,
  W: 100 * 366 * DAY,
  '1W': 100 * 366 * DAY,
  M: 100 * 366 * DAY,
  '1M': 100 * 366 * DAY,
};

export function maxHistoryWindowSeconds(resolution: string): number | undefined {
  return MAX_WINDOW_SECONDS[resolution];
}

export type HistoryWindow = { from: number; to: number; resolution: string };

/**
 * Parses and bounds the public history endpoint's time window before it can
 * reach a provider or the chunk allocator. Epoch seconds must be exact safe
 * integers: `parseInt` would quietly accept values like `123oops` and NaN
 * slips past ordinary range comparisons.
 */
export function parseHistoryWindow(
  input: { from: string | null; to: string | null; resolution: string | null },
  nowSeconds = Math.floor(Date.now() / 1000),
): { value: HistoryWindow } | { error: string } {
  const resolution = input.resolution || 'D';
  const maxWindow = maxHistoryWindowSeconds(resolution);
  if (!maxWindow) return { error: 'Unsupported resolution' };

  const parseSeconds = (raw: string | null, fallback: number): number | null => {
    if (raw == null || raw === '') return fallback;
    if (!/^-?\d+$/.test(raw)) return null;
    const value = Number(raw);
    return Number.isSafeInteger(value) ? value : null;
  };

  const from = parseSeconds(input.from, 0);
  const to = parseSeconds(input.to, nowSeconds);
  if (from == null || to == null || from < 0 || to < 0) {
    return { error: 'Invalid timestamps' };
  }
  if (from >= to) return { error: 'Invalid time range' };
  if (from > nowSeconds + FUTURE_TOLERANCE_SECONDS || to > nowSeconds + FUTURE_TOLERANCE_SECONDS) {
    return { error: 'Future time range is not allowed' };
  }
  if (to - from > maxWindow) return { error: 'Requested range is too large for this resolution' };

  return { value: { from, to, resolution } };
}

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
  if (Math.ceil((to - from) / maxSpan) > MAX_HISTORY_CHUNKS) {
    throw new RangeError(`History range exceeds the ${MAX_HISTORY_CHUNKS}-chunk safety limit`);
  }
  const spans: [number, number][] = [];
  for (let start = to; start > from; start -= maxSpan) {
    spans.push([Math.max(from, start - maxSpan), start]);
  }
  return spans;
}
