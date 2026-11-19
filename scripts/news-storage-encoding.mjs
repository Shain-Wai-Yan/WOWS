import { pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';
import { Redis } from '@upstash/redis';
import { decodeNewsPayload } from '../lib/news/snapshot-codec.ts';

/** Rollback helper: pause snapshot writers before restoring legacy readers. */
export async function restorePlaintextSnapshots(db, redis, apply = false) {
  const tx = await db.transaction('write');
  let rows = 0;
  try {
    const result = await tx.execute('SELECT id,payload FROM news_snapshots');
    for (const row of result.rows) {
      if (typeof row.payload !== 'string' || !row.payload.startsWith('wows:gzip:v1:')) continue;
      const plain = decodeNewsPayload(row.payload);
      JSON.parse(plain);
      rows++;
      if (apply) await tx.execute({ sql: 'UPDATE news_snapshots SET payload=? WHERE id=?', args: [plain, row.id] });
    }
    if (apply) await tx.commit(); else await tx.rollback();
  } catch (error) { await tx.rollback(); throw error; }
  finally { tx.close(); }
  // Legacy readers must not receive an encoded cache value after DB conversion.
  if (apply) {
    if (!redis) throw new Error('Redis access is required to verify cache rollback');
    await redis.del('wows:news:stories:latest', 'wows:crypto-news:snapshot:v1');
  }
  return { encodedRows: rows, applied: apply };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = createClient({ url: process.env.TURSO_DATABASE_URL || '', authToken: process.env.TURSO_AUTH_TOKEN });
  try {
    const apply = process.argv.includes('--apply');
    if (apply && !process.argv.includes('--confirm-writer-paused')) throw new Error('Pause writers and confirm before rollback');
    const redis = process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
      ? new Redis({ url: process.env.UPSTASH_REDIS_REST_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN }) : null;
    console.log(JSON.stringify(await restorePlaintextSnapshots(db, redis, apply)));
  } catch { console.error('Snapshot rollback incomplete; do not deploy legacy readers until durable and cache checks pass'); process.exitCode = 1; }
  finally { db.close(); }
}
