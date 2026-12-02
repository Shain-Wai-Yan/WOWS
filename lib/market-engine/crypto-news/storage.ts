import { getRedis } from '../../redis/client.ts';
import {
  readStoredNewsPayloadWithFingerprint,
  writeStoredNewsPayloadWithFingerprint,
  type StoredNewsPayloadFingerprint,
} from '../../news/storage/turso-store.ts';
import { parseCryptoSnapshot, type CryptoNewsSnapshot } from './snapshot.ts';
import { encodeNewsPayload } from '../../news/snapshot-codec.ts';

const KEY = 'wows:crypto-news:snapshot:v1';

let memoryCache: {
  fingerprint: StoredNewsPayloadFingerprint;
  snapshot: CryptoNewsSnapshot;
} | null = null;

export async function readCryptoNewsSnapshot(options: { durableOnly?: boolean } = {}): Promise<CryptoNewsSnapshot | null> {
  if (!options.durableOnly) {
    try {
      const cached = parseCryptoSnapshot(await getRedis()?.get(KEY));
      if (cached?.articles.length) return cached;
    } catch { /* Redis is optional; read durable data instead. */ }
  }
  try {
    const stored = await readStoredNewsPayloadWithFingerprint('crypto', memoryCache?.fingerprint);
    if (stored.status === 'unchanged' && memoryCache) {
      return memoryCache.snapshot;
    }
    if (stored.status === 'updated') {
      const snapshot = parseCryptoSnapshot(stored.payload);
      memoryCache = snapshot && stored.fingerprint ? { fingerprint: stored.fingerprint, snapshot } : null;
      return snapshot;
    }
    memoryCache = null;
    return null;
  } catch (error) {
    // A missing table is a legitimate first-run bootstrap. A failed archive read
    // must not be mistaken for an empty archive by the collection worker.
    const missing = error instanceof Error && /no such table:\s*news_snapshots/i.test(error.message);
    if (options.durableOnly && !missing) throw new Error('Crypto news archive could not be read');
    return null;
  }
}

export async function publishCryptoNewsSnapshot(input: CryptoNewsSnapshot): Promise<boolean> {
  const snapshot = parseCryptoSnapshot(input);
  if (!snapshot?.articles.length) throw new Error('Refusing empty or invalid crypto snapshot');
  const { changed, fingerprint } = await writeStoredNewsPayloadWithFingerprint('crypto', snapshot);
  if (changed && fingerprint) {
    memoryCache = { fingerprint, snapshot };
  }
  try {
    const redis = getRedis();
    if (changed === false && await redis?.expire(KEY, 3600)) return changed;
    await redis?.set(KEY, encodeNewsPayload(snapshot), { ex: 3600 });
  }
  catch { /* Successful durable publication remains authoritative. */ }
  return changed;
}
