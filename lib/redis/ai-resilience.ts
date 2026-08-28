/**
 * Shared resilience state for AI provider keys.
 *
 * Circuit state lives in Redis rather than module memory because the analyst
 * route can run on multiple serverless instances. Redis is deliberately
 * fail-open: if it is unavailable, a provider attempt is still allowed.
 */
import { createHash } from 'node:crypto';
import { getRedis } from './client.ts';

export type AiProvider = 'gemini' | 'groq';

const FAILURE_THRESHOLD = 3;
const FAILURE_WINDOW_SECONDS = 60;
const DEFAULT_COOLDOWN_MS = 60_000;
const CREDENTIAL_COOLDOWN_MS = 10 * 60_000;
const MAX_COOLDOWN_MS = 15 * 60_000;
const HALF_OPEN_PROBE_SECONDS = 15;
const MINUTE_TTL_SECONDS = 120;
const DAY_TTL_SECONDS = 2 * 24 * 60 * 60;

export interface AiCircuitDecision {
  allowed: boolean;
  retryAfterMs?: number;
  halfOpen?: boolean;
}

function fingerprint(secret: string): string {
  return createHash('sha256').update(secret).digest('hex').slice(0, 16);
}

function safePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function circuitKeys(provider: AiProvider, model: string, apiKey: string) {
  const base = `ai:circuit:${provider}:${safePart(model)}:${fingerprint(apiKey)}`;
  return {
    open: `${base}:open`,
    probe: `${base}:probe`,
    failures: `${base}:failures`,
  };
}

function usageKeys(provider: AiProvider, model: string, apiKey: string) {
  const minute = Math.floor(Date.now() / 60_000);
  // Google resets RPD at midnight Pacific, so use the same calendar boundary
  // for the operational daily counters rather than UTC midnight.
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const base = `ai:usage:${provider}:${safePart(model)}`;
  const key = fingerprint(apiKey);
  return {
    minute: `${base}:minute:${minute}`,
    day: `${base}:day:${safePart(day)}`,
    keyMinute: `${base}:key:${key}:minute:${minute}`,
    rateLimited: `${base}:rate-limited:${minute}`,
  };
}

function clampCooldown(retryAfterMs = 0, fallbackMs = DEFAULT_COOLDOWN_MS): number {
  return Math.min(MAX_COOLDOWN_MS, Math.max(fallbackMs, retryAfterMs));
}

/**
 * Ask whether a key may be attempted.
 *
 * An open circuit remains open until its provider-supplied retry time (or the
 * default cooldown) has passed. At that point exactly one request is allowed
 * through as a half-open probe for a short period.
 */
export async function acquireAiCircuit(
  provider: AiProvider,
  model: string,
  apiKey: string,
): Promise<AiCircuitDecision> {
  const redis = getRedis();
  if (!redis) return { allowed: true };

  const keys = circuitKeys(provider, model, apiKey);
  try {
    const rawOpenUntil = await redis.get<string | number>(keys.open);
    if (rawOpenUntil === null || rawOpenUntil === undefined) {
      return { allowed: true };
    }

    const openUntil = Number(rawOpenUntil);
    if (!Number.isFinite(openUntil)) {
      await redis.del(keys.open, keys.probe);
      return { allowed: true };
    }

    const remainingMs = openUntil - Date.now();
    if (remainingMs > 0) {
      return { allowed: false, retryAfterMs: remainingMs };
    }

    const probe = await redis.set(
      keys.probe,
      String(Date.now()),
      { nx: true, ex: HALF_OPEN_PROBE_SECONDS },
    );

    if (!probe) {
      return { allowed: false, retryAfterMs: HALF_OPEN_PROBE_SECONDS * 1000 };
    }

    return { allowed: true, halfOpen: true };
  } catch {
    // Resilience state must never become a dependency for the analyst.
    return { allowed: true };
  }
}

/** Record one provider/model attempt for operational visibility. */
export async function recordAiAttempt(
  provider: AiProvider,
  model: string,
  apiKey: string,
): Promise<void> {
  const redis = getRedis();
  if (!redis) return;

  const keys = usageKeys(provider, model, apiKey);
  try {
    const pipeline = redis.pipeline();
    pipeline
      .incr(keys.minute)
      .expire(keys.minute, MINUTE_TTL_SECONDS)
      .incr(keys.day)
      .expire(keys.day, DAY_TTL_SECONDS)
      .incr(keys.keyMinute)
      .expire(keys.keyMinute, MINUTE_TTL_SECONDS);
    await pipeline.exec();
  } catch {
    // Metrics are best effort and must not affect the provider request.
  }
}

/**
 * Record a failed attempt and open the key circuit when appropriate.
 * 429s open immediately because retrying the same key is known to be futile;
 * repeated network/5xx failures need three failures inside the failure window.
 */
export async function recordAiFailure(
  provider: AiProvider,
  model: string,
  apiKey: string,
  status: number | 'network',
  retryAfterMs = 0,
): Promise<void> {
  const redis = getRedis();
  if (!redis) return;

  const circuit = circuitKeys(provider, model, apiKey);
  const usage = usageKeys(provider, model, apiKey);

  try {
    const failureCount = await redis.incr(circuit.failures);
    await redis.expire(circuit.failures, FAILURE_WINDOW_SECONDS);

    const isRateLimited = status === 429;
    const isCredentialFailure = status === 401 || status === 403;
    const shouldOpen = isRateLimited || isCredentialFailure || failureCount >= FAILURE_THRESHOLD;

    const pipeline = redis.pipeline();
    if (isRateLimited) {
      pipeline.incr(usage.rateLimited).expire(usage.rateLimited, MINUTE_TTL_SECONDS);
    }

    if (shouldOpen) {
      const cooldownMs = clampCooldown(
        retryAfterMs,
        isCredentialFailure ? CREDENTIAL_COOLDOWN_MS : DEFAULT_COOLDOWN_MS,
      );
      const openUntil = Date.now() + cooldownMs;
      pipeline
        .set(circuit.open, String(openUntil), {
          ex: Math.ceil(cooldownMs / 1000) + HALF_OPEN_PROBE_SECONDS + 5,
        })
        .del(circuit.probe);
    }

    await pipeline.exec();
  } catch {
    // A Redis failure should not turn a provider failure into an app failure.
  }
}

/** A successful response closes the circuit and clears its failure window. */
export async function recordAiSuccess(
  provider: AiProvider,
  model: string,
  apiKey: string,
): Promise<void> {
  const redis = getRedis();
  if (!redis) return;

  const keys = circuitKeys(provider, model, apiKey);
  try {
    await redis.del(keys.open, keys.probe, keys.failures);
  } catch {
    // Best effort only.
  }
}
