import { createClient, type Client, type InStatement } from '@libsql/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { storedStory } from './fixtures/news-story.ts';
import { parseStoredStories } from '../lib/news/snapshot.ts';

let client: Client;
const sqlOf = (statement: InStatement) => typeof statement === 'string' ? statement : statement.sql;
beforeEach(() => {
  vi.resetModules();
  client = createClient({ url: 'file::memory:' });
  vi.stubEnv('TURSO_DATABASE_URL', 'file::memory:');
  vi.doMock('@libsql/client', () => ({ createClient: () => client }));
});
afterEach(() => {
  vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.doUnmock('@libsql/client'); client.close();
});

it('atomically replaces last-good snapshots and reads arbitrarily old stored data', async () => {
  const store = await import('../lib/news/storage/turso-store.ts');
  await store.writeNewsSnapshot([storedStory]);
  expect(await store.readNewsSnapshot()).toEqual([storedStory]);
  const replacement = { ...storedStory, id: 'replacement' };
  await store.writeNewsSnapshot([replacement]);
  expect(await store.readNewsSnapshot()).toEqual([replacement]);
  const rows = await client.execute('SELECT COUNT(*) AS n FROM news_snapshots');
  expect(rows.rows[0].n).toBe(1);
});
it('a failed replacement and an empty collection leave the preceding snapshot intact', async () => {
  const store = await import('../lib/news/storage/turso-store.ts');
  await store.writeNewsSnapshot([storedStory]);
  await expect(store.writeNewsSnapshot([])).rejects.toThrow('empty');
  const execute = client.execute.bind(client);
  vi.spyOn(client, 'execute').mockImplementation(async (statement) => {
    if (sqlOf(statement).startsWith('INSERT')) throw new Error('Write unavailable');
    return execute(statement);
  });
  await expect(store.writeNewsSnapshot([{ ...storedStory, id: 'failed' }])).rejects.toThrow('Write unavailable');
  expect(await store.readNewsSnapshot()).toEqual([storedStory]);
});
it('reads existing legacy rows during migration without DDL or a seven-day cutoff', async () => {
  await client.execute('CREATE TABLE news_stories (id TEXT PRIMARY KEY, payload TEXT, updated_at INTEGER)');
  await client.execute({ sql: 'INSERT INTO news_stories VALUES (?, ?, ?)', args: [storedStory.id, JSON.stringify(storedStory), storedStory.lastUpdatedAt] });
  const spy = vi.spyOn(client, 'execute');
  const store = await import('../lib/news/storage/turso-store.ts');
  expect(await store.readNewsSnapshot()).toEqual([storedStory]);
  expect(spy.mock.calls.every(([statement]) => sqlOf(statement).startsWith('SELECT'))).toBe(true);
});
it('returns an empty result on an uninitialized database without creating any tables', async () => {
  const store = await import('../lib/news/storage/turso-store.ts');
  expect(await store.readNewsSnapshot()).toEqual([]);
  const tables = await client.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
  expect(tables.rows).toHaveLength(0);
});
it('rejects malformed stored stories before public filtering', () => {
  expect(parseStoredStories('not-json')).toBeNull();
  expect(parseStoredStories([{ headline: 'Incomplete' }])).toBeNull();
  expect(parseStoredStories([{ ...storedStory, tickers: [null] }])).toBeNull();
  expect(parseStoredStories(JSON.stringify([storedStory]))).toEqual([storedStory]);
});
