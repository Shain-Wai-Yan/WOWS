import { expect, it, vi } from 'vitest';
import { createClient } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { restorePlaintextSnapshots } from '../scripts/news-storage-encoding.mjs';
import { encodeNewsPayload } from '../lib/news/snapshot-codec.ts';
it('supports a dry run and clears only news keys after restoring a compatible payload', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'wows-rollback-'));
  const db = createClient({ url: 'file:' + join(directory, 'test.db') });
  const redis = { del: vi.fn().mockResolvedValue(2) };
  const payload = { articles: Array.from({ length: 1000 }, () => 'Repeated news headline') };
  try {
    await db.execute('CREATE TABLE news_snapshots(id TEXT PRIMARY KEY,payload TEXT)');
    await db.execute({ sql: 'INSERT INTO news_snapshots VALUES (?,?)', args: ['crypto', encodeNewsPayload(payload, true)] });
    expect(await restorePlaintextSnapshots(db, redis)).toEqual({ encodedRows: 1, applied: false });
    expect(redis.del).not.toHaveBeenCalled();
    expect(await restorePlaintextSnapshots(db, redis, true)).toEqual({ encodedRows: 1, applied: true });
    expect(JSON.parse(String((await db.execute('SELECT payload FROM news_snapshots')).rows[0].payload))).toEqual(payload);
    expect(redis.del).toHaveBeenCalledWith('wows:news:stories:latest', 'wows:crypto-news:snapshot:v1');
    expect(await restorePlaintextSnapshots(db, redis, true)).toEqual({ encodedRows: 0, applied: true });
  } finally { db.close(); rmSync(directory, { recursive: true, force: true }); }
});
