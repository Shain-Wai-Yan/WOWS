/**
 * Spreads symbols across the Finnhub connections the worker holds.
 *
 * The free tier allows one socket per API key and 50 symbols on it, so N keys
 * is N*50 slots — but only if a symbol lands somewhere predictable. Hashing
 * rather than round-robin means a symbol maps to the same shard on every
 * worker restart and from every client, so two viewers of AAPL always share
 * one upstream subscription instead of occupying two slots on two shards.
 */

/** Finnhub's documented per-connection symbol cap on the free tier. */
export const SYMBOLS_PER_SHARD = 50;

/**
 * FNV-1a, 32-bit. Chosen for being short, dependency-free and stable across
 * runtimes — the worker and the browser must agree, and `Math.random`-style
 * distribution matters far less here than reproducibility.
 */
export function hashSymbol(symbol: string): number {
  let h = 0x811c9dc5;
  const s = symbol.toUpperCase();
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    // Multiply by the FNV prime (16777619) using shifts, then coerce back to
    // an unsigned 32-bit value — `Math.imul` alone would leave it signed.
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Which shard owns `symbol`, or -1 when there are no shards configured (no
 * keys in the environment, which is how the feature stays entirely off).
 */
export function shardForSymbol(symbol: string, shardCount: number): number {
  if (!Number.isInteger(shardCount) || shardCount <= 0) return -1;
  return hashSymbol(symbol) % shardCount;
}

/** Total equity symbols the pool can hold. */
export function poolCapacity(shardCount: number): number {
  return Math.max(0, shardCount) * SYMBOLS_PER_SHARD;
}
