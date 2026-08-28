/**
 * Redis cache for AI analyst responses.
 *
 * Only context-free questions (includeContext: false) are cached. Portfolio
 * context responses are user-specific and time-sensitive — they are always
 * generated fresh. Generic questions like "What is a P/E ratio?" or "Explain
 * NVDA's business model" are identical across every user and session, so
 * caching them saves Gemini/Groq API spend and latency.
 *
 * Cache key: SHA-256 hash of "{model}:{normalized standalone conversation}".
 * The caller only supplies a conversation here when it contains one standalone
 * user message, preventing one user's prior context from being reused.
 *
 * TTL: 5 minutes. Short enough that stale analysis doesn't persist; long
 * enough to absorb a burst of the same popular question.
 *
 * Fail-open: cache misses and Redis errors both return null, and the caller
 * falls through to the live provider chain unchanged.
 */
import { createHash } from 'node:crypto';
import { getRedis } from './client.ts';

const TTL_SECONDS = 300; // 5 minutes
const MIN_RESPONSE_LENGTH = 50; // don't cache error stubs
const MAX_RESPONSE_LENGTH = 15_000; // don't burn memory on huge essays

function buildKey(model: string, conversation: string): string {
  const hash = createHash('sha256')
    .update(`${model}:${conversation}`)
    .digest('hex')
    .slice(0, 24); // 24 hex chars = 96 bits, plenty of collision resistance
  return `ai:cache:${hash}`;
}

/**
 * Returns a previously cached response string, or null on a cache miss or
 * when Redis is unavailable.
 */
export async function getCachedAiResponse(
  model: string,
  conversation: string,
): Promise<string | null> {
  const redis = getRedis();
  if (!redis) return null;
  return redis.get<string>(buildKey(model, conversation)).catch(() => null);
}

/**
 * Stores a completed response in the cache. Silently skips responses that
 * are too short (likely an error state) or too long (memory cost not worth
 * it for a 5-minute entry).
 */
export async function setCachedAiResponse(
  model: string,
  conversation: string,
  response: string,
): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  if (response.length < MIN_RESPONSE_LENGTH || response.length > MAX_RESPONSE_LENGTH) return;
  await redis
    .set(buildKey(model, conversation), response, { ex: TTL_SECONDS })
    .catch(() => {});
}
