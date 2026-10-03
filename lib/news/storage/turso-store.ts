import { createClient, type Client } from '@libsql/client';
import type { MarketStory } from '../types.ts';

let client: Client | null = null;
let schemaReady: Promise<void> | null = null;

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
  maxAgeDays: number = DEFAULT_MAX_AGE_DAYS
): Promise<MarketStory[]> {
  const c = getTursoClient();
  if (!c) return [];

  try {
    await ensureSchema(c);
    const cutoffMs = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
    const result = await c.execute({
      sql: `SELECT payload FROM news_stories WHERE updated_at >= ? ORDER BY updated_at DESC LIMIT ?`,
      args: [cutoffMs, limit],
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
