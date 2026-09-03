import { createHmac } from 'node:crypto';
import { connectToDatabase } from '../../database/mongoose.ts';
import { withWritePermit } from '../../database/backup-gate.ts';
import {
  ObservabilityCounterModel,
  ObservabilityDailyRollupModel,
  ObservabilityEventModel,
  type ObservabilityFeature,
  type ObservabilityOutcome,
} from '../../database/models/observability.model.ts';
import { normalizeMetricLabels, normalizeModelFamily, type MetricLabels } from './contracts.ts';
import { normalizeProvider, normalizeQuotaKind } from './provider-evidence.ts';

const EVENT_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;
const ROLLUP_RETENTION_MS = 396 * 24 * 60 * 60 * 1_000;

export function pseudonymizeActor(actorId: string, secret: string): string {
  if (!actorId || secret.length < 16) throw new Error('A strong observability pseudonym key is required');
  return createHmac('sha256', secret).update(actorId).digest('hex');
}

export function pseudonymizeConfiguredActor(
  actorId?: string,
  observabilitySecret = process.env.OBSERVABILITY_PSEUDONYM_KEY,
  authenticationSecret = process.env.BETTER_AUTH_SECRET,
): string | undefined {
  if (!actorId) return undefined;
  const secret = [observabilitySecret, authenticationSecret]
    .find((candidate): candidate is string => Boolean(candidate && candidate.length >= 16));
  if (!secret) return undefined;
  return pseudonymizeActor(actorId, secret);
}

function utcDay(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function stableLabels(labels: MetricLabels): { labels: Record<string, string>; suffix: string } {
  const normalized = normalizeMetricLabels(labels);
  const suffix = Object.entries(normalized)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join(',');
  return { labels: normalized, suffix };
}

export async function recordActivity(input: {
  actorId?: string;
  feature: ObservabilityFeature;
  action: string;
  outcome?: ObservabilityOutcome;
}): Promise<boolean> {
  try {
    await connectToDatabase();
    const now = new Date();
    await withWritePermit('observability.activity', () => ObservabilityEventModel.create({
      actorHash: pseudonymizeConfiguredActor(input.actorId),
      feature: input.feature,
      action: input.action.slice(0, 64),
      outcome: input.outcome ?? 'success',
      occurredAt: now,
      expiresAt: new Date(now.getTime() + EVENT_RETENTION_MS),
    }));
    return true;
  } catch {
    // Observability is intentionally fail-open. Product work must never depend
    // on the telemetry store being available.
    return false;
  }
}

export async function incrementDurableCounter(
  metric: string,
  amount = 1,
  metricLabels: MetricLabels = {},
): Promise<boolean> {
  if (!Number.isFinite(amount)) return false;
  try {
    await connectToDatabase();
    const now = new Date();
    const day = utcDay(now);
    const { labels, suffix } = stableLabels(metricLabels);
    const counterKey = suffix ? `${metric}{${suffix}}` : metric;
    const rollupKey = `${day}:${counterKey}`;
    await withWritePermit('observability.counter', () => Promise.all([
      ObservabilityCounterModel.updateOne(
        { key: counterKey },
        { $setOnInsert: { key: counterKey, metric, labels }, $inc: { value: amount }, $set: { metricType: 'counter', updatedAt: now } },
        { upsert: true },
      ),
      ObservabilityDailyRollupModel.updateOne(
        { key: rollupKey },
        {
          $setOnInsert: {
            key: rollupKey,
            day,
            metric,
            labels,
            expiresAt: new Date(now.getTime() + ROLLUP_RETENTION_MS),
          },
          $inc: { value: amount },
          $set: { updatedAt: now },
        },
        { upsert: true },
      ),
    ]));
    return true;
  } catch {
    return false;
  }
}

export async function setDurableGauge(
  metric: string,
  value: number,
  metricLabels: MetricLabels = {},
): Promise<boolean> {
  if (!Number.isFinite(value)) return false;
  try {
    await connectToDatabase();
    const now = new Date();
    const day = utcDay(now);
    const { labels, suffix } = stableLabels(metricLabels);
    const counterKey = suffix ? `${metric}{${suffix}}` : metric;
    const rollupKey = `${day}:${counterKey}`;
    await withWritePermit('observability.gauge', () => Promise.all([
      ObservabilityCounterModel.updateOne(
        { key: counterKey },
        { $set: { key: counterKey, metric, metricType: 'gauge', labels, value, updatedAt: now } },
        { upsert: true },
      ),
      ObservabilityDailyRollupModel.updateOne(
        { key: rollupKey },
        {
          $set: {
            key: rollupKey,
            day,
            metric,
            labels,
            value,
            expiresAt: new Date(now.getTime() + ROLLUP_RETENTION_MS),
            updatedAt: now,
          },
        },
        { upsert: true },
      ),
    ]));
    return true;
  } catch {
    return false;
  }
}

export async function recordAccountDeletion(actorId: string): Promise<boolean> {
  const [counterRecorded] = await Promise.all([
    incrementDurableCounter('wows_account_deletions_total'),
    recordActivity({ actorId, feature: 'settings', action: 'account_deleted' }),
  ]);
  return counterRecorded;
}

export async function recordProviderRequest(input: {
  provider: string;
  outcome: 'success' | 'failure' | 'rate_limited' | 'timeout' | 'circuit_open' | 'cache_hit';
  model?: string;
}): Promise<void> {
  const nowSeconds = Date.now() / 1_000;
  const labels = { provider: normalizeProvider(input.provider) } as const;
  const writes: Promise<boolean>[] = [
    incrementDurableCounter('wows_provider_requests_total', 1, {
      ...labels,
      outcome: input.outcome,
      ...(input.model ? { model_family: normalizeModelFamily(input.model) } : {}),
    }),
    setDurableGauge('wows_provider_last_attempt_timestamp_seconds', nowSeconds, labels),
  ];
  if (input.outcome === 'success' || input.outcome === 'cache_hit') {
    writes.push(setDurableGauge('wows_provider_last_success_timestamp_seconds', nowSeconds, labels));
  } else {
    writes.push(setDurableGauge('wows_provider_last_failure_timestamp_seconds', nowSeconds, labels));
  }
  await Promise.all(writes);
}

export async function recordReportedProviderQuota(input: {
  provider: string;
  kind: string;
  used: number;
  limit?: number;
}): Promise<void> {
  if (!Number.isFinite(input.used) || input.used < 0) return;
  const provider = normalizeProvider(input.provider);
  const labels = { provider, kind: normalizeQuotaKind(input.kind) } as const;
  const writes: Promise<boolean>[] = [
    setDurableGauge('wows_provider_quota_used', input.used, labels),
    setDurableGauge('wows_provider_quota_reported_timestamp_seconds', Date.now() / 1_000, { provider }),
  ];
  if (input.limit !== undefined && Number.isFinite(input.limit) && input.limit > 0) {
    writes.push(setDurableGauge('wows_provider_quota_limit', input.limit, labels));
  }
  await Promise.all(writes);
}

export async function recordAiUsage(input: {
  provider: string;
  model: string;
  outcome: 'success' | 'failure' | 'cache_hit';
  inputTokens?: number;
  outputTokens?: number;
}): Promise<void> {
  const labels = { provider: normalizeProvider(input.provider), model_family: normalizeModelFamily(input.model), outcome: input.outcome } as const;
  const writes: Promise<boolean>[] = [incrementDurableCounter('wows_ai_requests_total', 1, labels)];
  if (input.inputTokens && input.inputTokens > 0) {
    writes.push(incrementDurableCounter('wows_ai_tokens_total', input.inputTokens, { ...labels, status: 'input' }));
  }
  if (input.outputTokens && input.outputTokens > 0) {
    writes.push(incrementDurableCounter('wows_ai_tokens_total', input.outputTokens, { ...labels, status: 'output' }));
  }
  await Promise.all(writes);
}
