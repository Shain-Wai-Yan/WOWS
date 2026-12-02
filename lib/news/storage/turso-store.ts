import { createClient, type Client } from '@libsql/client';
import type { MarketStory } from '../types.ts';
import { parseStoredStories } from '../snapshot.ts';
import { newsContentHash } from '../content-hash.ts';
import { encodeNewsPayload, decodeNewsPayload } from '../snapshot-codec.ts';

let client: Client | null = null;
let schemaReady: Promise<void> | null = null;
let snapshotSchemaReady: Promise<void> | null = null;
let snapshotSchemaClient: Client | null = null;

function getTursoClient(): Client | null {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url) return null;

  if (!client) {
    client = createClient({ url, authToken });
  }
  return client;
}

async function ensureSchema(c: Client): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await c.execute(`
        CREATE TABLE IF NOT EXISTS news_stories (
          id TEXT PRIMARY KEY,
          headline TEXT NOT NULL,
          category TEXT NOT NULL,
          importance TEXT NOT NULL,
          direction TEXT NOT NULL,
          tickers_json TEXT NOT NULL,
          payload TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        )
      `);
      await c.execute(`
        CREATE INDEX IF NOT EXISTS idx_news_stories_updated_at ON news_stories(updated_at DESC)
      `);
    })().catch((err) => {
      schemaReady = null;
      console.warn('[TursoNews] Schema creation warning:', err);
    });
  }
  await schemaReady;
}

const DEFAULT_MAX_AGE_DAYS = 7;
const DEFAULT_RETENTION_LIMIT = 1000;

export async function pruneOldStories(
  keepLimit: number = DEFAULT_RETENTION_LIMIT,
  maxAgeDays: number = DEFAULT_MAX_AGE_DAYS
): Promise<void> {
  const c = getTursoClient();
  if (!c) return;

  try {
    await ensureSchema(c);
    const cutoffMs = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;

    // 1. Delete stories older than rolling cutoff window (default 7 days)
    await c.execute({
      sql: `DELETE FROM news_stories WHERE updated_at < ?`,
      args: [cutoffMs],
    });

    // 2. Keep at most keepLimit stories by recency
    await c.execute({
      sql: `
        DELETE FROM news_stories
        WHERE id NOT IN (
          SELECT id FROM news_stories ORDER BY updated_at DESC LIMIT ?
        )
      `,
      args: [keepLimit],
    });
  } catch (err) {
    console.warn('[TursoNews] Prune old stories warning:', err);
  }
}

export async function clearStoriesDurable(): Promise<void> {
  const c = getTursoClient();
  if (!c) return;
  try {
    await ensureSchema(c);
    await c.execute(`DELETE FROM news_stories`);
  } catch (err) {
    console.warn('[TursoNews] Clear stories failed:', err);
  }
}

export async function saveStoriesDurable(stories: MarketStory[]): Promise<void> {
  const c = getTursoClient();
  if (!c || !stories || stories.length === 0) return;

  try {
    await ensureSchema(c);

    // Save up to 1000 most recent stories
    const toSave = stories.slice(0, DEFAULT_RETENTION_LIMIT);
    const statements = toSave.map((story) => ({
      sql: `
        INSERT OR REPLACE INTO news_stories
        (id, headline, category, importance, direction, tickers_json, payload, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        story.id,
        story.headline,
        story.category,
        story.importance,
        story.direction,
        JSON.stringify(story.tickers),
        JSON.stringify(story),
        story.lastUpdatedAt,
      ],
    }));

    const BATCH_CHUNK_SIZE = 100;
    for (let i = 0; i < statements.length; i += BATCH_CHUNK_SIZE) {
      const chunk = statements.slice(i, i + BATCH_CHUNK_SIZE);
      await c.batch(chunk, 'write');
    }

    // Run automated background retention pruning (removes >7d old & caps at 1000)
    void pruneOldStories().catch(() => {});
  } catch (err) {
    console.warn('[TursoNews] Save stories failed (fail-open):', err);
  }
}

export async function getStoriesDurable(
  limit: number = DEFAULT_RETENTION_LIMIT,
  maxAgeDays: number | null = DEFAULT_MAX_AGE_DAYS
): Promise<MarketStory[]> {
  const c = getTursoClient();
  if (!c) return [];

  try {
    // Reads must never initialize schemas or perform database maintenance.
    const cutoffMs = maxAgeDays === null ? null : Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
    const result = await c.execute({
      sql: `SELECT payload FROM news_stories ${cutoffMs === null ? '' : 'WHERE updated_at >= ?'} ORDER BY updated_at DESC LIMIT ?`,
      args: cutoffMs === null ? [limit] : [cutoffMs, limit],
    });

    const stories: MarketStory[] = [];
    for (const row of result.rows) {
      if (typeof row.payload === 'string') {
        try {
          stories.push(JSON.parse(row.payload));
        } catch {
          // ignore corrupted payload
        }
      }
    }
    return stories;
  } catch (err) {
    console.warn('[TursoNews] Get stories failed (fail-open):', err);
    return [];
  }
}

/** Atomic last-good snapshot, explicitly invoked by the collection worker only. */
export async function writeNewsSnapshot(stories: MarketStory[]): Promise<boolean> {
  if (!stories.length || !parseStoredStories(stories)) throw new Error('Refusing empty or invalid news snapshot');
  return writeStoredNewsPayload('latest', stories);
}

export interface StoredNewsPayloadFingerprint {
  contentHash: string;
  updatedAt: number;
}

async function ensureSnapshotSchema(c: Client): Promise<void> {
  if (snapshotSchemaClient !== c) {
    snapshotSchemaClient = c;
    snapshotSchemaReady = null;
  }
  if (!snapshotSchemaReady) {
    snapshotSchemaReady = (async () => {
      await c.execute(`CREATE TABLE IF NOT EXISTS news_snapshots (
        id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at INTEGER NOT NULL
      )`);
      await c.execute(`CREATE TABLE IF NOT EXISTS news_snapshot_checks (
        id TEXT PRIMARY KEY, content_hash TEXT NOT NULL, checked_at INTEGER NOT NULL
      )`);
    })().catch((err) => {
      snapshotSchemaReady = null;
      throw err;
    });
  }
  await snapshotSchemaReady;
}

export async function writeStoredNewsPayloadWithFingerprint(
  id: 'latest' | 'crypto',
  payload: unknown,
): Promise<{ changed: boolean; fingerprint?: StoredNewsPayloadFingerprint }> {
  const c = getTursoClient();
  if (!c) throw new Error('News snapshot persistence requires Turso configuration');
  await ensureSnapshotSchema(c);
  const hash = newsContentHash(id, payload);
  // A write transaction serializes comparison/publication across worker instances.
  const tx = await c.transaction('write');
  try {
    const previous = await tx.execute({
      sql: 'SELECT content_hash FROM news_snapshot_checks WHERE id = ?', args: [id],
    });
    let same = previous.rows[0]?.content_hash === hash;
    if (!previous.rows.length) {
      const legacy = await tx.execute({ sql: 'SELECT payload FROM news_snapshots WHERE id = ?', args: [id] });
      if (typeof legacy.rows[0]?.payload === 'string') {
        try { same = newsContentHash(id, JSON.parse(decodeNewsPayload(legacy.rows[0].payload))) === hash; }
        catch { /* Replace invalid legacy data with validated content. */ }
      }
    }
    const now = Date.now();
    let fingerprint: StoredNewsPayloadFingerprint | undefined;
    if (!same) {
      const encoded = encodeNewsPayload(payload);
      await tx.execute({
        sql: `INSERT INTO news_snapshots (id, payload, updated_at) VALUES (?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at`,
        args: [id, encoded, now],
      });
      fingerprint = { contentHash: hash, updatedAt: now };
    }
    await tx.execute({
      sql: `INSERT INTO news_snapshot_checks (id, content_hash, checked_at) VALUES (?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET content_hash=excluded.content_hash, checked_at=excluded.checked_at`,
      args: [id, hash, now],
    });
    await tx.commit();
    return { changed: !same, fingerprint };
  } catch (error) {
    await tx.rollback();
    throw error;
  } finally { tx.close(); }
}

/** A single durable row per pipeline; readers never initialize this schema. */
export async function writeStoredNewsPayload(id: 'latest' | 'crypto', payload: unknown): Promise<boolean> {
  const { changed } = await writeStoredNewsPayloadWithFingerprint(id, payload);
  return changed;
}

export async function readStoredNewsPayloadWithFingerprint(
  id: 'latest' | 'crypto',
  known?: StoredNewsPayloadFingerprint | null,
): Promise<
  | { status: 'missing' }
  | { status: 'unchanged'; fingerprint: StoredNewsPayloadFingerprint }
  | { status: 'updated'; payload: unknown; fingerprint: StoredNewsPayloadFingerprint | null }
> {
  const c = getTursoClient();
  if (!c) return { status: 'missing' };
  let row: Record<string, unknown> | undefined;
  try {
    const result = await c.execute({
      sql: `SELECT s.updated_at AS updated_at,
              c.content_hash AS content_hash,
              CASE
                WHEN c.content_hash IS NOT NULL
                 AND c.content_hash != ''
                 AND c.content_hash = ?
                 AND s.updated_at = ?
                THEN NULL
                ELSE s.payload
              END AS payload
            FROM news_snapshots s
            LEFT JOIN news_snapshot_checks c ON c.id = s.id
            WHERE s.id = ?`,
      args: [known?.contentHash ?? '', known?.updatedAt ?? -1, id],
    });
    row = result.rows[0];
  } catch (error) {
    const missingChecks = error instanceof Error && /no such table:\s*news_snapshot_checks/i.test(error.message);
    if (!missingChecks) throw error;
    const legacy = await c.execute({ sql: 'SELECT payload FROM news_snapshots WHERE id = ?', args: [id] });
    const legacyRow = legacy.rows[0];
    if (!legacyRow) return { status: 'missing' };
    return { status: 'updated', payload: legacyRow.payload ?? null, fingerprint: null };
  }
  if (!row) return { status: 'missing' };
  const contentHash = typeof row.content_hash === 'string' && row.content_hash ? row.content_hash : null;
  const updatedAt = Number(row.updated_at);
  const fingerprint =
    contentHash && Number.isFinite(updatedAt) ? { contentHash, updatedAt } : null;
  if (
    known &&
    fingerprint &&
    row.payload == null &&
    fingerprint.contentHash === known.contentHash &&
    fingerprint.updatedAt === known.updatedAt
  ) {
    return { status: 'unchanged', fingerprint };
  }
  return { status: 'updated', payload: row.payload ?? null, fingerprint };
}

export async function readStoredNewsPayload(id: 'latest' | 'crypto'): Promise<unknown> {
  const c = getTursoClient();
  if (!c) return null;
  const result = await c.execute({ sql: 'SELECT payload FROM news_snapshots WHERE id = ?', args: [id] });
  return result.rows[0]?.payload ?? null;
}

/** No TTL cutoff: outages retain the last successful snapshot. No DDL on reads. */
export async function readNewsSnapshot(): Promise<MarketStory[]> {
  const c = getTursoClient();
  if (!c) return [];
  try {
    const result = await c.execute({ sql: 'SELECT payload FROM news_snapshots WHERE id = ?', args: ['latest'] });
    const stories = parseStoredStories(result.rows[0]?.payload);
    if (stories?.length) return stories;
  } catch {
    // Migration compatibility: existing deployments have only news_stories.
  }
  return parseStoredStories(await getStoriesDurable(DEFAULT_RETENTION_LIMIT, null)) ?? [];
}
