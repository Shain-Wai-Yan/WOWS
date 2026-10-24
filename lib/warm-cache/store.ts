import { createClient, type Client } from '@libsql/client';

// Explicit extension: `npm test` runs lib files through Node's strip-only
// loader, which is a real ESM resolver and will not guess. `tsconfig.json`
// turns on `allowImportingTsExtensions` for exactly this.
import { isValidPayload, type WarmPayload } from './window.ts';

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
 * It also makes the hardest correctness problem disappear. Daily bars are not
 * immutable: a split or dividend makes the provider restate every close before
 * it. A store that appends today's bar and never revisits the rest drifts
 * quietly wrong on any symbol that splits, and nothing about the chart looks
 * broken. Because a refresh here rewrites the whole series, a restatement is
 * picked up on the next run without any reconciliation logic to get wrong.
 */

const TABLE = 'warm_bars';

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
 * Creates the table if it is not there yet, once per process.
 *
 * One table with no indexes beyond its primary key does not justify a migration
 * tool, and an idempotent create keeps a fresh Turso database working with no
 * setup step beyond handing over the credentials.
 */
export function ensureSchema(db: Client): Promise<void> {
  if (!schemaReady) {
    schemaReady = withTimeout(
      'schema initialization',
      WRITE_TIMEOUT_MS,
      db.execute(`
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
      `),
    ).then(() => undefined).catch((error) => {
      // Let a later run retry rather than caching the failure forever.
      schemaReady = null;
      if (error instanceof WarmStoreTimeoutError) discardClient(db);
      throw error;
    });
  }
  return schemaReady;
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
    const result = await withTimeout(
      'read',
      READ_TIMEOUT_MS,
      db.execute({
        sql: `SELECT payload, last_time, updated_at FROM ${TABLE} WHERE symbol = ? AND resolution = ?`,
        args: [symbol, resolution],
      }),
    );

    const row = result.rows[0];
    if (!row) return null;

    // The payload crossed a process boundary as JSON and may have been written
    // by an older build or a half-failed run, so it is parsed defensively.
    const payload: unknown = JSON.parse(String(row.payload));
    if (!isValidPayload(payload)) return null;

    return {
      payload,
      lastTime: Number(row.last_time),
      updatedAt: Number(row.updated_at),
    };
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
    const placeholders = normalized.map(() => '?').join(', ');
    const result = await withTimeout(
      'batch read',
      BATCH_READ_TIMEOUT_MS,
      db.execute({
        sql: `SELECT symbol, payload, last_time, updated_at FROM ${TABLE}
              WHERE resolution = ? AND symbol IN (${placeholders})`,
        args: [resolution, ...normalized],
      }),
    );

    const series: Record<string, WarmSeries> = {};
    for (const row of result.rows) {
      try {
        const symbol = String(row.symbol);
        const payload: unknown = JSON.parse(String(row.payload));
        if (!isValidPayload(payload)) continue;
        series[symbol] = {
          payload,
          lastTime: Number(row.last_time),
          updatedAt: Number(row.updated_at),
        };
      } catch {
        // One malformed cached row must not discard the other usable symbols.
      }
    }
    return series;
  } catch (error) {
    if (error instanceof WarmStoreTimeoutError) discardClient(db);
    if (process.env.NODE_ENV !== 'production' && !(error instanceof WarmStoreTimeoutError)) {
      console.warn('[warm-cache] batch read error:', error);
    }
    return {};
  }
}

/**
 * Writes one series, replacing whatever was there.
 *
 * `INSERT OR REPLACE` rather than an upsert of individual columns because a
 * refresh is a wholesale replacement by design — see the note above about
 * restated closes. Half-updating a row would recreate exactly the drift this
 * shape avoids.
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
      db.execute({
        sql: `INSERT OR REPLACE INTO ${TABLE}
                (symbol, resolution, payload, first_time, last_time, bar_count, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [
          symbol,
          resolution,
          JSON.stringify(payload),
          payload.t[0],
          payload.t[payload.t.length - 1],
          payload.t.length,
          Date.now(),
        ],
      }),
    );
  } catch (error) {
    if (error instanceof WarmStoreTimeoutError) discardClient(db);
    throw error;
  }
}
