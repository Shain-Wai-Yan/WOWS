import { createClient, type Client, type InStatement, type Row } from '@libsql/client';

// Explicit extension: `npm test` runs lib files through Node's strip-only
// loader, which is a real ESM resolver and will not guess. `tsconfig.json`
// turns on `allowImportingTsExtensions` for exactly this.
import {
  isValidPayload, mergeWarmBars, warmBars, warmPayload, WARM_OVERLAP_SECONDS, WARM_WINDOW_SECONDS,
  type WarmBar, type WarmPayload,
} from './window.ts';

/**
 * The persisted bar store: daily history for the curated symbols, refreshed
 * once a night so a chart does not have to race Yahoo on every page load.
 *
 * Server-side only — it reads credentials from the environment and holds a
 * database connection. Nothing here should ever be imported from a client
 * component.
 *
 * ## Why this exists at all
 *
 * Measured on a four-pane dashboard with a cold cache, every pane waits on its
 * own Yahoo round trip: 1517ms, 2048ms, 2068ms, 2176ms. The four requests go
 * out within six milliseconds of each other and run in parallel, so the delay
 * is not queueing and cannot be engineered away on our side — it is Yahoo's
 * per-ticker latency, and the ~660ms spread between the fastest and slowest is
 * exactly why panes visibly finish at different times.
 *
 * The route's existing in-memory cache does not help the common case either: it
 * is a module-level `Map`, so it starts empty after every cold start and every
 * deploy.
 *
 * ## Why one row per series rather than one row per bar
 *
 * A bar table would hold ~200,000 rows for this symbol set and need a range
 * query per request; this holds ~403 and needs a primary-key lookup. The
 * nightly refresh rewrites 403 rows instead of 200,000, and the stored payload
 * is already the exact columnar shape the history route returns, so serving is
 * a slice and a JSON parse rather than a reassembly.
 *
 * A base snapshot anchors a bounded set of recent changes. Periodic full
 * replacements reconcile provider restatements outside the recent window.
 */

const TABLE = 'warm_bars';
const DELTAS = 'warm_bars_deltas';
const CHECKS = 'warm_bars_refresh';

/** What the store hands back for a symbol; `payload` is already validated. */
export interface WarmSeries {
  payload: WarmPayload;
  lastTime: number;
  updatedAt: number;
}

let client: Client | null = null;
let lastUrl: string | undefined = undefined;
let lastToken: string | undefined = undefined;
let schemaReady: Promise<void> | null = null;
let unavailableUntil = 0;

const READ_TIMEOUT_MS = 1_500;
const BATCH_READ_TIMEOUT_MS = 2_500;
const WRITE_TIMEOUT_MS = 15_000;
const FAILURE_COOLDOWN_MS = 30_000;

class WarmStoreTimeoutError extends Error {
  constructor(operation: string, timeoutMs: number) {
    super(`warm store ${operation} timed out after ${timeoutMs}ms`);
    this.name = 'WarmStoreTimeoutError';
  }
}

async function withTimeout<T>(operation: string, timeoutMs: number, promise: Promise<T>): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(
      () => reject(new WarmStoreTimeoutError(operation, timeoutMs)),
      timeoutMs,
    );
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function discardClient(db: Client): void {
  if (client !== db) return;
  try {
    db.close();
  } catch {
    // Closing is best-effort; the route has already fallen back to providers.
  }
  client = null;
  lastUrl = undefined;
  lastToken = undefined;
  schemaReady = null;
  unavailableUntil = Date.now() + FAILURE_COOLDOWN_MS;
}

/**
 * The libSQL client, or `null` when the store is not configured.
 *
 * Null is a first-class answer, not a failure. Local development, CI, `npm run
 * build` and any deployment without Turso credentials must behave exactly as
 * they did before this cache existed — the route simply skips the lookup and
 * goes to the provider. Nothing here may throw for a missing environment
 * variable, because that would turn an optional accelerator into a hard
 * dependency of the app's most important endpoint.
 */
export function warmStore(): Client | null {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url) return null;

  if (Date.now() < unavailableUntil) return null;

  if (client && url === lastUrl && authToken === lastToken) {
    return client;
  }

  try {
    if (client) {
      client.close();
      schemaReady = null;
    }
    client = createClient({ url, authToken });
    lastUrl = url;
    lastToken = authToken;
    unavailableUntil = 0;
  } catch {
    // A malformed URL should degrade to "no cache", not take the route down.
    client = null;
    lastUrl = undefined;
    lastToken = undefined;
  }
  return client;
}

/** Whether the store is configured at all — cheap enough to call per request. */
export const warmStoreEnabled = (): boolean => Boolean(process.env.TURSO_DATABASE_URL);

/**
 * Initialize the cache tables on the writer once per process.
 */
export function ensureSchema(db: Client): Promise<void> {
  if (!schemaReady) {
    schemaReady = withTimeout(
      'schema initialization',
      WRITE_TIMEOUT_MS,
      db.batch([`
        CREATE TABLE IF NOT EXISTS ${TABLE} (
          symbol     TEXT    NOT NULL,
          resolution TEXT    NOT NULL,
          payload    TEXT    NOT NULL,
          first_time INTEGER NOT NULL,
          last_time  INTEGER NOT NULL,
          bar_count  INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          PRIMARY KEY (symbol, resolution)
        )
      `, `CREATE TABLE IF NOT EXISTS ${DELTAS} (
        symbol TEXT NOT NULL, resolution TEXT NOT NULL, bar_time INTEGER NOT NULL,
        o REAL NOT NULL, h REAL NOT NULL, l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL,
        base_updated_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
        PRIMARY KEY (symbol, resolution, bar_time)
      )`, `CREATE TABLE IF NOT EXISTS ${CHECKS} (
        symbol TEXT NOT NULL, resolution TEXT NOT NULL, base_updated_at INTEGER NOT NULL,
        checked_at INTEGER NOT NULL, recent_payload TEXT NOT NULL, delta_count INTEGER NOT NULL,
        PRIMARY KEY (symbol, resolution)
      )`], 'write'),
    ).then(() => undefined).catch((error) => {
      // Let a later run retry rather than caching the failure forever.
      schemaReady = null;
      if (error instanceof WarmStoreTimeoutError) discardClient(db);
      throw error;
    });
  }
  return schemaReady;
}

const CHECK_JOIN = `LEFT JOIN ${CHECKS} r ON r.symbol = w.symbol AND r.resolution = w.resolution
  AND r.base_updated_at = w.updated_at`;

function decodePayload(value: unknown): WarmPayload | null {
  try {
    const payload: unknown = JSON.parse(String(value));
    return isValidPayload(payload) && payload.t.length ? payload : null;
  } catch {
    return null;
  }
}

async function readRows(db: Client, symbols: string[], resolution: string): Promise<Record<string, WarmSeries>> {
  const filter = `w.resolution = ? AND w.symbol IN (${symbols.map(() => '?').join(', ')})`;
  const args = [resolution, ...symbols];
  const base = `SELECT w.symbol, w.payload, w.last_time, w.updated_at`;
  let rows: Row[];
  const deltas = new Map<string, WarmBar[]>();
  try {
    const [snapshots, changes] = await db.batch([
      { sql: `${base}, r.checked_at FROM ${TABLE} w ${CHECK_JOIN} WHERE ${filter}`, args },
      {
        sql: `SELECT d.* FROM ${TABLE} w JOIN ${DELTAS} d ON d.symbol = w.symbol AND d.resolution = w.resolution
          AND d.base_updated_at = w.updated_at WHERE ${filter}`, args,
      },
    ], 'read');
    rows = snapshots.rows;
    for (const row of changes.rows) {
      const symbol = String(row.symbol);
      const bars = deltas.get(symbol) ?? [];
      bars.push({ time: Number(row.bar_time), open: Number(row.o), high: Number(row.h), low: Number(row.l),
        close: Number(row.c), volume: Number(row.v) });
      deltas.set(symbol, bars);
    }
  } catch (error) {
    if (!(error instanceof Error) || !/no such table:\s*warm_bars_(?:deltas|refresh)\b/i.test(error.message)) throw error;
    // Readers may be released before the upgraded writer initializes the schema.
    rows = (await db.execute({ sql: `${base} FROM ${TABLE} w WHERE ${filter}`, args })).rows;
  }

  const series: Record<string, WarmSeries> = Object.create(null);
  for (const row of rows) {
    const payload = decodePayload(row.payload);
    if (!payload) continue;
    const symbol = String(row.symbol);
    const checkedAt = Number(row.checked_at ?? 0);
    const changes = deltas.get(symbol);
    const current = (checkedAt && checkedAt !== Number(row.updated_at)) || changes?.length
      ? warmPayload(mergeWarmBars(warmBars(payload), changes ?? [], Math.floor(checkedAt / 1000) - WARM_WINDOW_SECONDS))
      : payload;
    if (current.t.length) series[symbol] = {
      payload: current, lastTime: current.t.at(-1)!, updatedAt: checkedAt || Number(row.updated_at),
    };
  }
  return series;
}

/**
 * Reads one stored series.
 *
 * Returns `null` for every failure mode there is — not configured, network
 * down, row absent, payload unparseable, columns ragged — because the caller's
 * response to all of them is identical: go to the provider. Distinguishing them
 * at the call site would only add branches that all do the same thing.
 */
export async function readSeries(symbol: string, resolution: string): Promise<WarmSeries | null> {
  const db = warmStore();
  if (!db) return null;

  try {
    return (await withTimeout('read', READ_TIMEOUT_MS, readRows(db, [symbol], resolution)))[symbol] ?? null;
  } catch (error) {
    if (error instanceof WarmStoreTimeoutError) discardClient(db);
    if (process.env.NODE_ENV !== 'production' && !(error instanceof WarmStoreTimeoutError)) {
      console.warn(`[warm-cache] read error for ${symbol}:${resolution}:`, error);
    }
    return null;
  }
}

/**
 * Reads many stored series in one libSQL request.
 *
 * The screener needs the same completed daily window for dozens of symbols.
 * Sending those as individual route requests turns a local calculation into
 * dozens of HTTP and Turso round trips, even when every row is already warm.
 */
export async function readSeriesBatch(
  symbols: string[],
  resolution: string,
): Promise<Record<string, WarmSeries>> {
  const db = warmStore();
  if (!db) return {};

  const normalized = Array.from(new Set(
    symbols.map((symbol) => symbol.trim().toUpperCase()).filter(Boolean),
  )).slice(0, 100);
  if (normalized.length === 0) return {};

  try {
    return await withTimeout('batch read', BATCH_READ_TIMEOUT_MS, readRows(db, normalized, resolution));
  } catch (error) {
    if (error instanceof WarmStoreTimeoutError) discardClient(db);
    if (process.env.NODE_ENV !== 'production' && !(error instanceof WarmStoreTimeoutError)) {
      console.warn('[warm-cache] batch read error:', error);
    }
    return {};
  }
}

export interface WarmRefreshState {
  baseUpdatedAt: number;
  checkedAt: number;
  lastTime: number;
  recent: WarmBar[];
  deltaCount: number;
}

function refreshQuery(symbols: string[], resolution: string, fields: string): InStatement {
  return {
    sql: `SELECT w.symbol, w.updated_at, r.checked_at, ${fields} FROM ${TABLE} w ${CHECK_JOIN}
      WHERE w.resolution = ? AND w.symbol IN (${symbols.map(() => '?').join(', ')})`,
    args: [resolution, ...symbols],
  };
}

export async function readRefreshStates(symbols: string[], resolution: string): Promise<Map<string, WarmRefreshState>> {
  const db = warmStore();
  if (!db) throw new Error('Warm store unavailable');
  await ensureSchema(db);
  const states = new Map<string, WarmRefreshState>();
  try {
    const result = await withTimeout('refresh state', BATCH_READ_TIMEOUT_MS, db.execute(
      refreshQuery(symbols, resolution, 'COALESCE(r.recent_payload, w.payload) AS recent, r.delta_count'),
    ));
    for (const row of result.rows) {
      const payload = decodePayload(row.recent);
      const lastTime = payload?.t.at(-1) ?? 0;
      states.set(String(row.symbol), {
        baseUpdatedAt: Number(row.updated_at), checkedAt: Number(row.checked_at ?? 0),
        lastTime, recent: payload ? warmBars(payload, lastTime - WARM_OVERLAP_SECONDS) : [],
        deltaCount: Number(row.delta_count ?? 0),
      });
    }
    return states;
  } catch (error) {
    if (error instanceof WarmStoreTimeoutError) discardClient(db);
    throw error;
  }
}

export type WarmRefreshWrite = { symbol: string; previous?: WarmRefreshState } & (
  { kind: 'full'; bars: WarmBar[] } |
  { kind: 'incremental'; changes: WarmBar[]; recent: WarmBar[]; deltaCount: number }
);

function replaceBase(symbol: string, resolution: string, payload: WarmPayload, updatedAt: number): InStatement[] {
  return [
    {
      sql: `INSERT OR REPLACE INTO ${TABLE} (symbol, resolution, payload, first_time, last_time, bar_count, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [symbol, resolution, JSON.stringify(payload), payload.t[0], payload.t.at(-1)!, payload.t.length, updatedAt],
    },
    { sql: `DELETE FROM ${DELTAS} WHERE symbol = ? AND resolution = ?`, args: [symbol, resolution] },
    { sql: `DELETE FROM ${CHECKS} WHERE symbol = ? AND resolution = ?`, args: [symbol, resolution] },
  ];
}

function recordCheck(symbol: string, resolution: string, baseUpdatedAt: number, checkedAt: number,
  recent: WarmBar[], deltaCount: number): InStatement {
  return {
    sql: `INSERT OR REPLACE INTO ${CHECKS} (symbol, resolution, base_updated_at, checked_at, recent_payload, delta_count)
      VALUES (?, ?, ?, ?, ?, ?)`,
    args: [symbol, resolution, baseUpdatedAt, checkedAt, JSON.stringify(warmPayload(recent)), deltaCount],
  };
}

/** Write one chunk atomically, skipping any series another writer changed after the Yahoo fetch started. */
export async function writeRefreshBatch(resolution: string, writes: WarmRefreshWrite[], now: number): Promise<Set<string>> {
  const db = warmStore();
  if (!db) throw new Error('Warm store unavailable');
  if (!writes.length) return new Set();
  try {
    return await withTimeout('refresh batch write', WRITE_TIMEOUT_MS, (async () => {
      const tx = await db.transaction('write');
      try {
        const { rows } = await tx.execute(refreshQuery(writes.map(write => write.symbol), resolution, 'w.last_time'));
        const current = new Map(rows.map(row => [String(row.symbol), row]));
        const statements: InStatement[] = [];
        const written = new Set<string>();
        for (const write of writes) {
          const { symbol, previous } = write;
          const row = current.get(symbol);
          if (Number(row?.updated_at ?? 0) !== (previous?.baseUpdatedAt ?? 0) ||
              Number(row?.checked_at ?? 0) !== (previous?.checkedAt ?? 0)) continue;
          const checkedAt = Math.max(now, (previous?.checkedAt ?? 0) + 1, (previous?.baseUpdatedAt ?? 0) + 1);
          if (write.kind === 'full') {
            const latest = write.bars.at(-1)!.time;
            statements.push(...replaceBase(symbol, resolution, warmPayload(write.bars), checkedAt),
              recordCheck(symbol, resolution, checkedAt, checkedAt,
                write.bars.filter(bar => bar.time >= latest - WARM_OVERLAP_SECONDS), 0));
          } else {
            const baseUpdatedAt = previous!.baseUpdatedAt;
            for (const bar of write.changes) statements.push({
              sql: `INSERT OR REPLACE INTO ${DELTAS} (symbol, resolution, bar_time, o, h, l, c, v, base_updated_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              args: [symbol, resolution, bar.time, bar.open, bar.high, bar.low, bar.close, bar.volume, baseUpdatedAt, checkedAt],
            });
            if (!write.changes.length && previous!.checkedAt) {
              statements.push({
                sql: `UPDATE ${CHECKS} SET checked_at = ? WHERE symbol = ? AND resolution = ?`,
                args: [checkedAt, symbol, resolution],
              });
            } else {
              statements.push(recordCheck(symbol, resolution, baseUpdatedAt, checkedAt, write.recent, write.deltaCount));
            }
          }
          written.add(symbol);
        }
        if (statements.length) await tx.batch(statements);
        await tx.commit();
        return written;
      } finally {
        tx.close();
      }
    })());
  } catch (error) {
    if (error instanceof WarmStoreTimeoutError) discardClient(db);
    throw error;
  }
}

/**
 * Writes one series, replacing whatever was there.
 *
 * A full refresh discards the old delta generation in the same transaction.
 */
export async function writeSeries(
  symbol: string,
  resolution: string,
  payload: WarmPayload,
): Promise<void> {
  const db = warmStore();
  if (!db) {
    if (!warmStoreEnabled()) {
      throw new Error('warm store is not configured');
    }
    throw new Error('warm store is temporarily unavailable due to a recent timeout (cooldown)');
  }
  if (payload.t.length === 0) throw new Error(`refusing to store an empty series for ${symbol}`);

  await ensureSchema(db);
  try {
    await withTimeout(
      'write',
      WRITE_TIMEOUT_MS,
      db.batch(replaceBase(symbol, resolution, payload, Date.now()), 'write'),
    );
  } catch (error) {
    if (error instanceof WarmStoreTimeoutError) discardClient(db);
    throw error;
  }
}
