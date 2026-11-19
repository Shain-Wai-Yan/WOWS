import { gzipSync, gunzipSync } from 'node:zlib';

const PREFIX = 'wows:gzip:v1:';
const MAX_BYTES = 2 * 1024 * 1024;

/** Storage-only encoding. Enable writes only after all readers are deployed. */
export function encodeNewsPayload(value: unknown, enabled = process.env.NEWS_SNAPSHOT_COMPRESSION_ENABLED === 'true'): string {
  const raw = JSON.stringify(value);
  if (Buffer.byteLength(raw) > MAX_BYTES) throw new Error('News payload exceeds storage limit');
  if (!enabled || Buffer.byteLength(raw) < 16384) return raw;
  const compressed = PREFIX + gzipSync(raw, { level: 1 }).toString('base64');
  return compressed.length < Buffer.byteLength(raw) * .85 ? compressed : raw;
}

export function decodeNewsPayload(value: string): string {
  if (Buffer.byteLength(value) > MAX_BYTES) throw new Error('Stored news exceeds size limit');
  if (!value.startsWith(PREFIX)) return value;
  const encoded = value.slice(PREFIX.length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error('Invalid stored news encoding');
  return gunzipSync(Buffer.from(encoded, 'base64'), { maxOutputLength: MAX_BYTES }).toString('utf8');
}
