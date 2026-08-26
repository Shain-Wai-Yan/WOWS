/**
 * Redis-backed index of symbols that have at least one active price alert.
 *
 * Why this exists:
 *   `evaluateActiveAlerts()` in lib/alerts/alert-engine.ts currently does a
 *   full MongoDB collection scan every 15 seconds just to discover which
 *   symbols need pricing. This Redis Set is a fast index that replaces that
 *   discovery step — the full alert documents still come from MongoDB, but
 *   the symbol list is served from memory.
 *
 * Consistency model:
 *   The set is updated on every create / delete / reactivate operation, so
 *   it stays in sync with MongoDB under normal operation. In the rare case
 *   that it drifts (Redis flush, missed update), `evaluateActiveAlerts()`
 *   falls back to the full MongoDB scan rather than missing alerts — the
 *   existing behaviour is always the safe fallback.
 *
 * Fail-open: every function here is a no-op when Redis is unavailable.
 * The alert engine's MongoDB path continues working unchanged.
 */
import { getRedis } from './client.ts';

const KEY = 'alerts:symbols';

/** Record that a symbol now has at least one active alert. */
export async function addAlertSymbol(symbol: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  await redis.sadd(KEY, symbol).catch(() => {});
}

/**
 * Remove a symbol from the index.
 *
 * The caller (alert-engine.ts) is responsible for checking that no other
 * active alerts remain for this symbol before calling this — this function
 * does the Redis write, not the MongoDB verification.
 */
export async function removeAlertSymbol(symbol: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  await redis.srem(KEY, symbol).catch(() => {});
}

/**
 * Returns the set of symbols that have active alerts, or an empty array
 * when Redis is unavailable. An empty result is the cue for the caller to
 * fall back to the full MongoDB scan.
 */
export async function getAlertSymbols(): Promise<string[]> {
  const redis = getRedis();
  if (!redis) return [];
  return redis.smembers(KEY).catch(() => []);
}
