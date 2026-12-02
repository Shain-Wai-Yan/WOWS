/**
 * Deciding what a stored series can answer, and whether it is still current.
 *
 * Pure and import-free, like `lib/chart-layouts.ts`, so the test runner can load
 * it directly — everything here is either arithmetic on a bar array or calendar
 * reasoning, and both are exactly the kind of thing that is easy to get subtly
 * wrong and impossible to notice by looking at a chart.
 */

/** A stored series, columnar, ascending by `t`. The shape the history route already returns. */
export interface WarmPayload {
  /** Bar times, SECONDS, ascending. */
  t: number[];
  o: number[];
  h: number[];
  l: number[];
  c: number[];
  v: number[];
}

/** What the store holds alongside the bars, and what the freshness gate reads. */
export interface WarmRow {
  /** Time (seconds) of the newest bar held. */
  lastTime: number;
  /** When the row was last written (ms epoch). */
  updatedAt: number;
}

/** The history route's own response shape, mirrored here so this file imports nothing. */
export interface WarmSlice {
  s: 'ok' | 'no_data';
  t?: number[];
  o?: number[];
  h?: number[];
  l?: number[];
  c?: number[];
  v?: number[];
}

export const DAY_SECONDS = 24 * 3600;
export const WARM_WINDOW_SECONDS = 730 * DAY_SECONDS;
export const WARM_OVERLAP_SECONDS = 10 * DAY_SECONDS;

/**
 * How long after a session's own midnight the provider is trusted to have
 * published that day's finished bar. 28 hours — the following day at 04:00 UTC.
 *
 * Measured from the session's midnight rather than from its close because a
 * session is identified by its date, and its close is at a different UTC hour
 * in summer than in winter. US equities close at 20:00 UTC under daylight time
 * and 21:00 otherwise, and Yahoo needs a while beyond that to settle the daily
 * candle; 04:00 the next day clears both with room, and lands the boundary in
 * the small hours UTC when no market is opening.
 *
 * The consequence worth stating plainly: **today's own bar is never the
 * expected one.** At 09:00 UTC on a Monday the US market has not even opened,
 * so the newest session anyone could have published is Friday's. Getting this
 * backwards is what the tests around this constant exist to catch.
 */
const SESSION_SETTLE_HOURS = 28;

/**
 * How many sessions behind the expected one a series may fall and still be
 * served.
 *
 * This is the holiday allowance, and it is deliberately a session count rather
 * than a calendar. Every one of the fourteen exchanges in the curated set keeps
 * its own holidays; maintaining a table for all of them — and updating it every
 * year — buys nothing here, because the question being asked is only "has the
 * refresh job stopped working", not "was the market open on this specific day".
 *
 * Two sessions absorbs Thanksgiving, Christmas, Golden Week and the rest. A job
 * that has genuinely died keeps falling further behind every night, so it still
 * trips this within about three days.
 */
const HOLIDAY_SLACK_SESSIONS = 2;

/** Midnight UTC on the day `ms` falls in. */
function utcMidnight(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000;
}

/** Saturday or Sunday in UTC. */
function isWeekend(seconds: number): boolean {
  const day = new Date(seconds * 1000).getUTCDay();
  return day === 0 || day === 6;
}

/** The weekday before `seconds`, skipping the weekend. */
function previousWeekday(seconds: number): number {
  let cursor = seconds - DAY_SECONDS;
  while (isWeekend(cursor)) cursor -= DAY_SECONDS;
  return cursor;
}

/**
 * The most recent trading session the provider should have finished publishing,
 * as a session DATE (midnight UTC), not an instant.
 *
 * Dates rather than timestamps is what lets one function serve all fourteen
 * exchanges: a daily bar is stamped with its session, so Friday's bar is
 * Friday's bar whether it came from NASDAQ, the LSE or the TSE, and no
 * per-exchange timezone handling is needed to compare them.
 *
 * Weekends walk back to Friday. That is the whole point of this function
 * existing rather than a wall-clock staleness test: Friday's close to Monday
 * morning is about sixty-three hours, so any "older than 48h is stale" rule
 * rejects perfectly current data every Monday and sends the entire grid back to
 * the provider it was built to avoid — on the busiest morning of the week.
 */
export function expectedLastSession(nowMs: number): number {
  // Wind the clock back by the settle allowance and ask what day it is then.
  // Whatever session that lands on is the newest one whose bar should exist.
  const settled = utcMidnight(nowMs - SESSION_SETTLE_HOURS * 3600 * 1000);

  // Landing on a weekend means the newest settled session is the Friday before
  // it — which is also what makes the Monday-morning case come out right.
  return isWeekend(settled) ? previousWeekday(settled) : settled;
}

/**
 * Whether a stored series is current enough to serve.
 *
 * Asks the only question that matters — does this reach the latest session the
 * provider should have published — rather than how many hours have elapsed.
 * Anything short of that by more than the holiday allowance falls through to
 * the live provider, so a refresh job that has stopped degrades this back to
 * the speed it had before the cache existed rather than to wrong prices.
 */
export function isWarmUsable(row: WarmRow, nowMs: number): boolean {
  if (!Number.isFinite(row.lastTime) || row.lastTime <= 0) return false;

  let acceptable = expectedLastSession(nowMs);
  for (let i = 0; i < HOLIDAY_SLACK_SESSIONS; i++) acceptable = previousWeekday(acceptable);

  // The stored bar is dated by session, so compare on the session date: a bar
  // stamped at any hour of an acceptable trading day counts as that day.
  return utcMidnight(row.lastTime * 1000) >= acceptable;
}

/** First index with `arr[i] >= target`, or `arr.length`. */
function lowerBound(arr: number[], target: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export type WarmBar = { time: number; open: number; high: number; low: number; close: number; volume: number };

export function warmBars(payload: WarmPayload, from = 0): WarmBar[] {
  return payload.t.slice(lowerBound(payload.t, from)).map((time, offset, dates) => {
    const i = payload.t.length - dates.length + offset;
    return { time, open: payload.o[i], high: payload.h[i], low: payload.l[i], close: payload.c[i], volume: payload.v[i] };
  });
}

export function warmPayload(bars: WarmBar[]): WarmPayload {
  return {
    t: bars.map(bar => bar.time), o: bars.map(bar => bar.open), h: bars.map(bar => bar.high),
    l: bars.map(bar => bar.low), c: bars.map(bar => bar.close), v: bars.map(bar => bar.volume),
  };
}

export function mergeWarmBars(base: WarmBar[], changes: WarmBar[], from: number): WarmBar[] {
  const byTime = new Map(base.map(bar => [bar.time, bar]));
  for (const bar of changes) byTime.set(bar.time, bar);
  return [...byTime.values()].filter(bar => bar.time >= from).sort((a, b) => a.time - b.time);
}

/**
 * The bars a stored series holds for `[from, to]`, inclusive, as a response the
 * route can return unchanged.
 *
 * Binary search rather than a filter because the series is two years deep and
 * this runs on every request the cache answers — the whole reason the cache is
 * worth having is that answering is cheap.
 *
 * An empty window is reported as `no_data` and left at that. Deciding whether
 * that means "a weekend" or "the start of history" needs a `nextTime` probe
 * against the provider, which is the route's job and stays there.
 */
export function sliceWindow(payload: WarmPayload, from: number, to: number): WarmSlice {
  const times = payload.t;
  if (!Array.isArray(times) || times.length === 0) return { s: 'no_data' };

  const start = lowerBound(times, from);
  const end = lowerBound(times, to + 1);
  if (end <= start) return { s: 'no_data' };

  return {
    s: 'ok',
    t: times.slice(start, end),
    o: payload.o.slice(start, end),
    h: payload.h.slice(start, end),
    l: payload.l.slice(start, end),
    c: payload.c.slice(start, end),
    v: payload.v.slice(start, end),
  };
}

/**
 * Whether a decoded payload is actually usable.
 *
 * Written because the payload crosses a process boundary as JSON: it is
 * whatever was in the database, which may predate a schema change or have been
 * written by a half-failed job. A malformed row must fall through to the live
 * provider, never throw inside the request.
 */
export function isValidPayload(value: unknown): value is WarmPayload {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  const columns = ['t', 'o', 'h', 'l', 'c', 'v'] as const;
  if (!columns.every((k) => Array.isArray(p[k]))) return false;

  const length = (p.t as unknown[]).length;
  return columns.every((k) => (p[k] as unknown[]).length === length);
}
