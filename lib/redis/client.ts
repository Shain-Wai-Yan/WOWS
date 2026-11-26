/**
 * Upstash Redis client — shared singleton for the entire project.
 *
 * Deliberately fail-open: when UPSTASH_REDIS_REST_URL or
 * UPSTASH_REDIS_REST_TOKEN are unset (local dev without Redis configured,
 * CI, staging), getRedis() returns null and every caller treats that as
 * "Redis unavailable — skip the Redis path". The system degrades to its
 * pre-Redis behaviour, never hard-crashes.
 *
 * Both the Next.js app (Vercel) and the Node.js workers (Northflank) import
 * this file. @upstash/redis uses HTTP REST under the hood, so it works
 * identically in serverless functions (no TCP socket held open) and in
 * long-running Node processes.
 */
import { Redis, type RedisConfigNodejs } from '@upstash/redis';

let _redis: Redis | null = null;

function redisConnection() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) return null;

  // Upstash Redis uses no-store fetch under the hood. During Next.js static site generation
  // (phase-production-build), calling no-store fetch triggers DYNAMIC_SERVER_USAGE errors.
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    return null;
  }

  return { url, token };
}

export function createRedis(options: Pick<RedisConfigNodejs, 'signal' | 'retry'>): Redis | null {
  const connection = redisConnection();
  return connection ? new Redis({ ...connection, ...options }) : null;
}

export function getRedis(): Redis | null {
  const connection = redisConnection();
  return connection ? (_redis ??= new Redis(connection)) : null;
}
