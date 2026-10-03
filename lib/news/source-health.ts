import type { NewsSourceHealth } from './types.ts';

// In-memory circuit breaker and health store across serverless requests in the current node process
const healthMap = new Map<string, NewsSourceHealth>();

const FAILURE_DEGRADED_THRESHOLD = 3;
const FAILURE_DISABLED_THRESHOLD = 5;
const COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes cooldown before testing a disabled source again

export function getSourceHealth(sourceId: string): NewsSourceHealth {
  let record = healthMap.get(sourceId);
  if (!record) {
    record = {
      sourceId,
      status: 'active',
      lastSuccessAt: null,
      lastFailureAt: null,
      consecutiveFailures: 0,
      latencyMs: 0,
    };
    healthMap.set(sourceId, record);
  }
  return record;
}

export function shouldSkipSource(sourceId: string): boolean {
  const health = getSourceHealth(sourceId);
  if (health.status !== 'disabled') {
    return false;
  }
  // If in disabled state, check if cooldown elapsed to allow a probe
  if (health.lastFailureAt && Date.now() - health.lastFailureAt > COOLDOWN_MS) {
    return false;
  }
  return true;
}

export function recordSourceSuccess(sourceId: string, latencyMs: number): void {
  const health = getSourceHealth(sourceId);
  health.status = 'active';
  health.consecutiveFailures = 0;
  health.lastSuccessAt = Date.now();
  health.latencyMs = latencyMs;
  health.errorReason = undefined;
}

export function recordSourceFailure(sourceId: string, error: unknown): void {
  const health = getSourceHealth(sourceId);
  health.consecutiveFailures += 1;
  health.lastFailureAt = Date.now();
  health.errorReason = error instanceof Error ? error.message : String(error);

  if (health.consecutiveFailures >= FAILURE_DISABLED_THRESHOLD) {
    health.status = 'disabled';
  } else if (health.consecutiveFailures >= FAILURE_DEGRADED_THRESHOLD) {
    health.status = 'degraded';
  }
}

export function getAllSourcesHealth(): NewsSourceHealth[] {
  return Array.from(healthMap.values());
}
