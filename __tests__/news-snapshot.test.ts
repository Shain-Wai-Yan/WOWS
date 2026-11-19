import { createClient, type Client, type InStatement } from '@libsql/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { storedStory } from './fixtures/news-story.ts';
import { parseStoredStories } from '../lib/news/snapshot.ts';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let client: Client;
let directory: string;
const sqlOf = (statement: InStatement) => typeof statement === 'string' ? statement : statement.sql;
beforeEach(() => {
  vi.resetModules();
  directory = mkdtempSync(join(tmpdir(), 'wows-snapshot-'));
  const url = 'file:' + join(directory, 'test.db');
  client = createClient({ url });
  vi.stubEnv('TURSO_DATABASE_URL', url);
  vi.doMock('@libsql/client', () => ({ createClient: () => client }));
});
afterEach(() => {
  vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.doUnmock('@libsql/client'); client.close();
  rmSync(directory, { recursive: true, force: true });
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
  await client.execute(`CREATE TRIGGER reject_write BEFORE INSERT ON news_snapshots
    BEGIN SELECT RAISE(ABORT, 'Write unavailable'); END`);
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
it('records successful checks without replacing unchanged payloads across cold module loads', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(1000);
  let store = await import('../lib/news/storage/turso-store.ts');
  expect(await store.writeNewsSnapshot([storedStory])).toBe(true);
  vi.resetModules();
  store = await import('../lib/news/storage/turso-store.ts');
  vi.mocked(Date.now).mockReturnValue(2000);
  expect(await store.writeNewsSnapshot([{ ...storedStory, lastUpdatedAt: 123456 }])).toBe(false);
  const payload = await client.execute('SELECT updated_at, payload FROM news_snapshots');
  const check = await client.execute('SELECT checked_at FROM news_snapshot_checks');
  expect(payload.rows[0].updated_at).toBe(1000);
  expect(JSON.parse(String(payload.rows[0].payload))[0].lastUpdatedAt).toBe(storedStory.lastUpdatedAt);
  expect(check.rows[0].checked_at).toBe(2000);
});
it('rolls both payload and check state back if metadata publication fails', async () => {
  const store = await import('../lib/news/storage/turso-store.ts');
  await store.writeNewsSnapshot([storedStory]);
  const before = await client.execute('SELECT content_hash FROM news_snapshot_checks');
  await client.execute(`CREATE TRIGGER reject_check BEFORE INSERT ON news_snapshot_checks
    BEGIN SELECT RAISE(ABORT, 'Metadata unavailable'); END`);
  await expect(store.writeNewsSnapshot([{ ...storedStory, headline: 'Changed story' }])).rejects.toThrow('Metadata unavailable');
  expect(await store.readNewsSnapshot()).toEqual([storedStory]);
  expect((await client.execute('SELECT content_hash FROM news_snapshot_checks')).rows).toEqual(before.rows);
});
