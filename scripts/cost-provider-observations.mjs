import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';

/** Database credentials provide operational observations, not billing attestations. */
/** @param {Record<string,string|undefined>} [env] */
export async function collectProviderObservations(env = process.env, dependencies = {}) {
  const fetcher = dependencies.fetch ?? fetch;
  const connect = dependencies.createClient ?? createClient;
  const at = new Date().toISOString();
  const observations = [];
  const missing = (provider, reason) => observations.push({ provider, confidence: 'Unavailable', value: null, measuredAt: at, reason, scopeComplete: false });
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    try {
      const url = new URL(env.UPSTASH_REDIS_REST_URL);
      if (url.protocol !== 'https:' || url.username || url.password) throw Error('Invalid URL');
      const r = await fetcher(url, { method: 'POST', headers: {
        authorization: 'Bearer ' + env.UPSTASH_REDIS_REST_TOKEN, 'content-type': 'application/json',
      }, body: JSON.stringify(['INFO']), signal: AbortSignal.timeout(15000) });
      const j = await r.json();
      if (!r.ok || typeof j.result !== 'string') throw Error('INFO unavailable');
      const info = Object.fromEntries(j.result.split('\n').filter(x => x.includes(':')).map(line => {
        const split = line.indexOf(':'); return [line.slice(0, split), line.slice(split + 1).trim()];
      }));
      const fields = ['used_memory', 'maxmemory', 'total_commands_processed'];
      for (const name of fields) {
        const value = Number(info[name]);
        if (info[name] === undefined || !Number.isFinite(value) || value < 0) continue;
        observations.push({ provider: 'Upstash', name, value, confidence: 'Measured', measuredAt: at,
          source: 'Redis INFO', scope: 'configured database', scopeComplete: false,
          note: name === 'total_commands_processed' ? 'Counter reset window unspecified; not billing-cycle usage' : 'Operational database memory counter' });
      }
      missing('Upstash billing', 'Management API credentials or a billing-cycle export are required for account command usage');
    } catch { missing('Upstash', 'Database INFO could not be collected; credentials and raw errors omitted'); }
  } else missing('Upstash', 'Database credentials absent');
  if (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN) {
    let db;
    try {
      db = connect({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN });
      const pages = Number((await db.execute('PRAGMA page_count')).rows[0]?.page_count);
      const size = Number((await db.execute('PRAGMA page_size')).rows[0]?.page_size);
      if (!Number.isFinite(pages) || pages < 0 || !Number.isFinite(size) || size <= 0) throw Error('Invalid page counters');
      observations.push({ provider: 'Turso', name: 'allocatedBytes', value: pages * size, confidence: 'Estimated',
        source: 'SQLite page_count × page_size', scope: 'configured database', scopeComplete: false, measuredAt: at,
        note: 'Database allocation estimate; not account storage, row usage or a billing-period total' });
      missing('Turso billing', 'Management API credentials or billing-cycle exports are required for account reads/writes/limits');
    } catch { missing('Turso', 'Database allocation could not be collected; credentials and raw errors omitted'); }
    finally { db?.close(); }
  } else missing('Turso', 'Database credentials absent');
  return { schemaVersion: 1, collectedAt: at, financialGateEligible: false, observations };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (!process.argv[2]) throw Error('Output path required');
    await writeFile(process.argv[2], JSON.stringify(await collectProviderObservations(), null, 2) + '\n', { mode: 0o600 });
    console.log('Wrote provider observations; account-wide financial evidence remains separate');
  } catch { console.error('Provider observation collection failed; credentials were not displayed'); process.exitCode = 1; }
}
