import { readFileSync } from 'node:fs';
import { connectToDatabase } from '../../database/mongoose.ts';
import { backupDatabases, BACKUP_RUN_COLLECTION } from '../../database/backup-gate.ts';
import { PriceAlertModel } from '../../database/models/alert.model.ts';
import { ObservabilityCounterModel, ObservabilityDailyRollupModel, ObservabilityEventModel } from '../../database/models/observability.model.ts';
import { OutboundEmailModel } from '../../database/models/outboundEmail.model.ts';
import { PaperWorkModel } from '../../database/models/paperWork.model.ts';
import { PaperAccountModel, PaperOrderModel, PaperTradeModel } from '../../database/models/paperTrading.model.ts';
import { getRedis } from '../redis/client.ts';
import { warmStore } from '../warm-cache/store.ts';
import { PrometheusDocument } from './prometheus.ts';
import { pseudonymizeConfiguredActor, setDurableGauge } from './store.ts';
import { forecastCapacity } from './forecast.ts';
import { countMeaningfulUsers } from './meaningful-users.ts';
import { OBSERVED_PROVIDERS, resolveProviderEvidence } from './provider-evidence.ts';
import { runBoundedProbe, type ProbeResult } from './probe.ts';

const DAY_MS = 24 * 60 * 60 * 1_000;

type PackageManifest = { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };

function manifest(): PackageManifest {
  try {
    return JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as PackageManifest;
  } catch {
    return {};
  }
}

const COMPONENTS = [
  ['nextjs', 'application', 'runtime', 'next'],
  ['react', 'application', 'build', 'react'],
  ['typescript', 'application', 'build', 'typescript'],
  ['mongodb', 'data', 'runtime', 'mongodb'],
  ['mongoose', 'data', 'library', 'mongoose'],
  ['turso', 'data', 'runtime', '@libsql/client'],
  ['redis', 'data', 'runtime', '@upstash/redis'],
  ['tradingview', 'market_experience', 'runtime', ''],
  ['finnhub', 'market_provider', 'external', ''],
  ['yahoo_finance', 'market_provider', 'external', ''],
  ['alpaca', 'market_provider', 'external', ''],
  ['binance', 'market_provider', 'external', ''],
  ['coingecko', 'market_provider', 'external', ''],
  ['cloudflare', 'infrastructure', 'external', ''],
  ['vercel', 'infrastructure', 'external', ''],
  ['northflank', 'infrastructure', 'external', ''],
  ['inngest', 'jobs', 'external', 'inngest'],
  ['resend', 'communications', 'external', 'resend'],
  ['gemini', 'ai', 'external', '@ai-sdk/google'],
  ['groq', 'ai', 'external', '@ai-sdk/groq'],
  ['authentication', 'wows_system', 'runtime', 'better-auth'],
  ['paper_trading', 'wows_system', 'runtime', ''],
  ['alerts', 'wows_system', 'runtime', ''],
  ['live_streaming', 'wows_system', 'runtime', ''],
  ['email_queue', 'wows_system', 'runtime', ''],
  ['warm_cache', 'wows_system', 'runtime', ''],
  ['database_backup', 'wows_system', 'runtime', ''],
] as const;

/**
 * Authoritative registration lifecycle metrics:
 * - wows_registration_starts_total: initial signups started
 * - wows_registrations_total: accounts verified and completed
 * - wows_registration_expired_total: unverified accounts expired after 24h
 * - wows_account_deletions_total: user-initiated account closures
 */
export const AUTH_LIFECYCLE_METRICS = [
  'wows_registration_starts_total',
  'wows_registrations_total',
  'wows_registration_expired_total',
  'wows_account_deletions_total',
] as const;

const CONFIG_KEYS: Record<string, string[]> = {
  nextjs: ['WOWS_PUBLIC_HEALTH_URL'],
  mongodb: ['MONGODB_URI'],
  turso: ['TURSO_DATABASE_URL'],
  redis: ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
  tradingview: ['NEXT_PUBLIC_CL_LIBRARY_BUNDLE'],
  finnhub: ['FINNHUB_API_KEY'],
  yahoo_finance: [],
  alpaca: ['ALPACA_API_KEY', 'ALPACA_API_SECRET'],
  binance: [],
  coingecko: ['COINGECKO_API_KEY'],
  cloudflare: ['CLOUDFLARE_ACCOUNT_ID'],
  vercel: ['VERCEL_ENV'],
  northflank: ['NORTHFLANK_PROJECT_ID'],
  inngest: ['INNGEST_EVENT_KEY'],
  resend: ['RESEND_EMAIL_API_KEY'],
  gemini: ['GOOGLE_API_KEYS'],
  groq: ['GROQ_API_KEYS'],
};

// These services publish their own live state from the worker that owns the
// connection. Emitting a second "unavailable" series here would make the
// service catalog ambiguous after Prometheus adds its scrape-job labels.
const WORKER_OWNED_HEALTH = new Set(['nextjs', 'finnhub', 'binance', 'paper_trading', 'alerts', 'live_streaming']);
const EVIDENCE_OWNED_HEALTH = new Set(['yahoo_finance', 'alpaca', 'coingecko', 'cloudflare', 'inngest', 'resend', 'gemini', 'groq']);

const CONFIG_ANY_KEYS: Record<string, string[]> = {
  finnhub: ['FINNHUB_API_KEY', 'FINNHUB_STREAM_KEYS'],
  coingecko: ['COINGECKO_API_KEY', 'COINGEKO_API_KEY'],
  resend: ['RESEND_EMAIL_API_KEY', 'RESEND_E_MAIL_API_KEY', 'RESEND_API_KEY'],
  gemini: ['GOOGLE_API_KEYS', 'GEMINI_API_KEY'],
};

function configured(component: string): boolean {
  const anyKeys = CONFIG_ANY_KEYS[component];
  if (anyKeys?.some((key) => Boolean(process.env[key]))) return true;
  const keys = CONFIG_KEYS[component];
  if (!keys) return true;
  if (keys.length === 0) return true;
  return keys.every((key) => Boolean(process.env[key]));
}

function versionOf(packageName: string, pkg: PackageManifest): string {
  if (!packageName) return 'app';
  return (pkg.dependencies?.[packageName] ?? pkg.devDependencies?.[packageName] ?? 'unknown').replace(/^[^0-9]*/, '') || 'unknown';
}

type DependencyHealth = Record<'nextjs' | 'mongodb' | 'redis' | 'turso', ProbeResult<unknown>>;

async function dependencyHealth(): Promise<DependencyHealth> {
  const redisClient = getRedis();
  const tursoClient = warmStore();
  const [nextjs, mongodb, redis, turso] = await Promise.all([
    runBoundedProbe(configured('nextjs'), 5_000, async (signal) => {
      const response = await fetch(process.env.WOWS_PUBLIC_HEALTH_URL!, {
        method: 'HEAD',
        signal,
        redirect: 'follow',
      });
      if (!response.ok) throw new Error('unhealthy response');
      return true;
    }),
    runBoundedProbe(configured('mongodb'), 5_000, async () => {
      const mongoose = await connectToDatabase();
      const db = mongoose.connection.db;
      if (!db) throw new Error('not connected');
      await db.command({ ping: 1 });
      const stats = await db.command({ dbStats: 1, scale: 1 }).catch(() => null);
      return typeof stats?.storageSize === 'number' ? stats.storageSize : undefined;
    }),
    runBoundedProbe(Boolean(redisClient), 5_000, async () => {
      await redisClient!.ping();
      const keys = await redisClient!.dbsize().catch(() => 0);
      return { keys: Number(keys ?? 0) };
    }),
    runBoundedProbe(Boolean(tursoClient), 5_000, async () => {
      try {
        const stats = await tursoClient!.execute(
          'SELECT count(*) as series, coalesce(sum(bar_count), 0) as candles, coalesce(sum(length(payload)), 0) as bytes FROM warm_bars'
        );
        const row = stats.rows[0];
        return {
          series: Number(row?.series ?? 0),
          candles: Number(row?.candles ?? 0),
          bytes: Number(row?.bytes ?? 0),
        };
      } catch {
        await tursoClient!.execute('SELECT 1');
        return { series: 0, candles: 0, bytes: 0 };
      }
    }),
  ]);
  return { nextjs, mongodb, redis, turso };
}

export async function collectProductMetrics(): Promise<string> {
  const metrics = new PrometheusDocument();
  const pkg = manifest();
  const now = new Date();
  const dayAgo = new Date(now.getTime() - DAY_MS);

  const health = await dependencyHealth();
  for (const [service, probe] of Object.entries(health)) {
    metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy, 0 down, -1 unavailable, -2 not configured.', probe.health, { service });
    if (probe.checkedAtSeconds !== undefined) {
      metrics.metric('wows_service_last_checked_timestamp_seconds', 'gauge', 'Unix timestamp of the latest bounded dependency check.', probe.checkedAtSeconds, { service });
    }
    if (probe.durationSeconds !== undefined) {
      metrics.metric('wows_service_probe_duration_seconds', 'gauge', 'Duration of the latest bounded dependency check.', probe.durationSeconds, { service });
    }
  }

  for (const [component, category, kind, packageName] of COMPONENTS) {
    metrics.metric('wows_component_info', 'gauge', 'WOWS deployed component inventory.', 1, {
      component,
      category,
      kind,
      version: versionOf(packageName, pkg),
    });
    metrics.metric('wows_component_configured', 'gauge', 'Whether a WOWS component is configured.', configured(component) ? 1 : 0, { component });
    if (!(component in health) && !WORKER_OWNED_HEALTH.has(component) && !EVIDENCE_OWNED_HEALTH.has(component) && ['runtime', 'external'].includes(kind)) {
      metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy, 0 down, -1 unavailable, -2 not configured.', configured(component) ? -1 : -2, { service: component });
    }
  }

  if (health.mongodb.health === 1) {
    const mongoose = await connectToDatabase();
    const db = mongoose.connection.db!;
    const [
      users,
      activeSessions,
      meaningfulUsers,
      featureUsers,
      paperAccounts,
      openOrders,
      paperTrades,
      activeTraders,
      activeAlerts,
      triggeredAlerts,
      readyWork,
      claimedWork,
      queuedEmails,
      failedEmails,
      emailsSentToday,
      durableCounters,
      dailyProviderUsage,
    ] = await Promise.all([
      db.collection('user').countDocuments(),
      db.collection('session').countDocuments({ $or: [{ updatedAt: { $gte: dayAgo } }, { createdAt: { $gte: dayAgo } }] }),
      ObservabilityEventModel.distinct('actorHash', { actorHash: { $exists: true }, occurredAt: { $gte: dayAgo }, outcome: 'success' }),
      ObservabilityEventModel.aggregate<{ _id: string; count: number }>([
        { $match: { actorHash: { $exists: true }, occurredAt: { $gte: dayAgo }, outcome: 'success' } },
        { $group: { _id: { feature: '$feature', actorHash: '$actorHash' } } },
        { $group: { _id: '$_id.feature', count: { $sum: 1 } } },
      ]),
      PaperAccountModel.countDocuments(),
      PaperOrderModel.countDocuments({ status: 'open' }),
      PaperTradeModel.countDocuments(),
      PaperTradeModel.distinct('userId', { executedAt: { $gte: dayAgo } }),
      PriceAlertModel.countDocuments({ status: 'active' }),
      PriceAlertModel.countDocuments({ status: 'triggered' }),
      PaperWorkModel.countDocuments({ status: 'ready' }),
      PaperWorkModel.countDocuments({ status: 'claimed' }),
      OutboundEmailModel.countDocuments({ status: { $in: ['queued', 'sending'] } }),
      OutboundEmailModel.countDocuments({ status: 'failed' }),
      OutboundEmailModel.countDocuments({
        status: { $in: ['sent', 'delivered'] },
        updatedAt: { $gte: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) },
      }),
      ObservabilityCounterModel.find().lean(),
      ObservabilityDailyRollupModel.find({ day: now.toISOString().slice(0, 10), metric: 'wows_provider_requests_total' }).lean(),
    ]);

    const providerGauge = (metric: string, provider: string) => durableCounters.find((item) => (
      item.metric === metric && item.labels?.provider === provider
    ));
    const activeTraderHashes = activeTraders
      .map((userId) => pseudonymizeConfiguredActor(String(userId)))
      .filter((actorHash): actorHash is string => Boolean(actorHash));
    // A configured pseudonym key lets us compute the true union. If this
    // collector has neither secret, paper-trade evidence still supplies a
    // conservative lower bound instead of incorrectly reporting zero.
    const productActiveUsers = countMeaningfulUsers({
      eventActorHashes: meaningfulUsers,
      activeTraderHashes,
      activeTraderCount: activeTraders.length,
      registeredUserCount: users,
    });
    const dailyRequests = new Map<string, number>();
    for (const item of dailyProviderUsage) {
      const provider = item.labels?.provider;
      if (!provider) continue;
      dailyRequests.set(provider, (dailyRequests.get(provider) ?? 0) + item.value);
    }

    for (const provider of OBSERVED_PROVIDERS) {
      const lastAttempt = providerGauge('wows_provider_last_attempt_timestamp_seconds', provider)?.value;
      const lastSuccess = providerGauge('wows_provider_last_success_timestamp_seconds', provider)?.value;
      const lastFailure = providerGauge('wows_provider_last_failure_timestamp_seconds', provider)?.value;
      const reportedQuotaAt = providerGauge('wows_provider_quota_reported_timestamp_seconds', provider)?.value;
      const requestEstimate = dailyRequests.get(provider);
      const state = resolveProviderEvidence({
        // The collector intentionally does not receive every application
        // secret. Durable request evidence still proves the provider is in use.
        configured: configured(provider) || lastAttempt !== undefined || requestEstimate !== undefined,
        lastAttemptSeconds: lastAttempt,
        lastSuccessSeconds: lastSuccess,
        lastFailureSeconds: lastFailure,
        reportedQuotaAtSeconds: reportedQuotaAt,
        estimatedRequests: requestEstimate,
      }, now.getTime() / 1_000);

      if (EVIDENCE_OWNED_HEALTH.has(provider)) {
        metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy, 0 down, -1 stale or unavailable, -2 not configured.', state.health, { service: provider });
      }
      metrics.metric('wows_provider_quota_confidence', 'gauge', 'Quota confidence derived from fresh provider reports or durable request accounting.', 1, {
        provider,
        quota_confidence: state.quotaConfidence,
      });
      if (requestEstimate !== undefined) {
        metrics.metric('wows_provider_requests_window', 'gauge', 'Durable provider requests observed in the current UTC window.', requestEstimate, {
          provider,
          window: 'utc_day',
        });
      }
    }

    const providerGaugeMetrics = new Set([
      'wows_provider_last_attempt_timestamp_seconds',
      'wows_provider_last_success_timestamp_seconds',
      'wows_provider_last_failure_timestamp_seconds',
      'wows_provider_quota_reported_timestamp_seconds',
      'wows_provider_quota_used',
      'wows_provider_quota_limit',
    ]);
    for (const gauge of durableCounters) {
      if (gauge.metricType !== 'gauge' || !providerGaugeMetrics.has(gauge.metric)) continue;
      metrics.metric(gauge.metric, 'gauge', 'Durable bounded provider observation.', gauge.value, gauge.labels);
    }

    const quotaGauges = durableCounters.filter((item) => item.metricType === 'gauge' && item.metric === 'wows_provider_quota_used');
    for (const used of quotaGauges) {
      const limit = durableCounters.find((item) => item.metricType === 'gauge'
        && item.metric === 'wows_provider_quota_limit'
        && item.labels?.provider === used.labels?.provider
        && item.labels?.kind === used.labels?.kind) ?? (
          used.labels?.kind?.startsWith('emails_daily_') ? { value: 100 } : undefined
        );
      if (limit && limit.value > 0) {
        metrics.metric('wows_provider_quota_utilization_ratio', 'gauge', 'Provider-reported quota utilization from zero to one.', used.value / limit.value, used.labels);
      }
    }

    metrics.metric('wows_users', 'gauge', 'Current authoritative WOWS user count.', users);
    metrics.metric('wows_sessions_active', 'gauge', 'Recently active authenticated sessions.', activeSessions, { window: '24h' });
    metrics.metric('wows_product_active_users', 'gauge', 'Distinct users with meaningful product activity or executed paper trades.', productActiveUsers, { window: '24h' });
    for (const feature of featureUsers) {
      metrics.metric('wows_feature_active_users', 'gauge', 'Distinct pseudonymous users by bounded feature.', feature.count, {
        feature: feature._id,
        window: '24h',
      });
    }
    metrics.metric('wows_paper_accounts', 'gauge', 'Current paper-trading accounts.', paperAccounts);
    metrics.metric('wows_paper_open_orders', 'gauge', 'Current open paper orders.', openOrders);
    metrics.metric('wows_paper_trades_total', 'counter', 'Authoritative cumulative paper trades.', paperTrades);
    metrics.metric('wows_paper_active_traders', 'gauge', 'Distinct paper traders in the selected window.', activeTraders.length, { window: '24h' });
    metrics.metric('wows_alerts', 'gauge', 'Current price alerts by status.', activeAlerts, { status: 'active' });
    metrics.metric('wows_alerts', 'gauge', 'Current price alerts by status.', triggeredAlerts, { status: 'triggered' });
    metrics.metric('wows_worker_queue_depth', 'gauge', 'Paper worker queue depth by status.', readyWork, { service: 'paper_worker', status: 'ready' });
    metrics.metric('wows_worker_queue_depth', 'gauge', 'Paper worker queue depth by status.', claimedWork, { service: 'paper_worker', status: 'claimed' });
    metrics.metric('wows_email_queue_depth', 'gauge', 'Outbound email queue depth.', queuedEmails, { status: 'pending' });
    metrics.metric('wows_email_queue_depth', 'gauge', 'Outbound email queue depth.', failedEmails, { status: 'failed' });
    metrics.metric('wows_emails_sent_today', 'gauge', 'Total outbound emails sent during the current UTC day.', emailsSentToday);
    await setDurableGauge('wows_emails_sent_today', emailsSentToday);

    const resendDailyLimit = Number(process.env.RESEND_DAILY_EMAIL_LIMIT ?? 100);
    metrics.metric('wows_provider_quota_used', 'gauge', 'Durable bounded provider observation.', emailsSentToday, { provider: 'resend', kind: 'emails_daily' });
    metrics.metric('wows_provider_quota_limit', 'gauge', 'Durable bounded provider observation.', resendDailyLimit, { provider: 'resend', kind: 'emails_daily' });
    metrics.metric('wows_provider_quota_utilization_ratio', 'gauge', 'Provider-reported quota utilization from zero to one.', emailsSentToday / resendDailyLimit, { provider: 'resend', kind: 'emails_daily' });

    for (const counter of durableCounters) {
      if (!/^wows_[a-z0-9_:]+$/.test(counter.metric)) continue;
      // Older documents predate metricType. Prometheus counters conventionally
      // end in `_total`, so this keeps legacy counters while preventing durable
      // gauge snapshots from being emitted a second time as counters.
      if (counter.metricType !== 'counter' && !counter.metric.endsWith('_total')) continue;
      metrics.metric(counter.metric, 'counter', 'Durable WOWS operational counter.', counter.value, counter.labels);
    }

    await Promise.all([
      setDurableGauge('wows_users', users),
      setDurableGauge('wows_sessions_active', activeSessions, { window: '24h' }),
      setDurableGauge('wows_product_active_users', productActiveUsers, { window: '24h' }),
    ]);

    const mongoBytes = typeof health.mongodb.value === 'number' ? health.mongodb.value : undefined;
    if (mongoBytes !== undefined) {
      metrics.metric('wows_storage_bytes', 'gauge', 'Observed storage consumption in bytes.', mongoBytes, { service: 'mongodb' });
      await setDurableGauge('wows_storage_bytes', mongoBytes, { service: 'mongodb' });
      const mongoLimit = Number(process.env.WOWS_MONGODB_STORAGE_LIMIT_BYTES ?? 512 * 1024 * 1024); // 512 MB default for Atlas M0 Free Tier
      if (mongoLimit > 0) {
        metrics.metric('wows_capacity_current', 'gauge', 'Current use of a configured capacity.', mongoBytes, { service: 'mongodb', kind: 'storage_bytes' });
        metrics.metric('wows_capacity_limit', 'gauge', 'Configured capacity limit.', mongoLimit, { service: 'mongodb', kind: 'storage_bytes' });
        metrics.metric('wows_capacity_utilization_ratio', 'gauge', 'Current capacity utilization from zero to one.', mongoBytes / mongoLimit, { service: 'mongodb', kind: 'storage_bytes' });
        const history = await ObservabilityDailyRollupModel.find({ metric: 'wows_storage_bytes', 'labels.service': 'mongodb' })
          .sort({ day: 1 })
          .limit(30)
          .select('day value')
          .lean();
        const forecast = forecastCapacity(history.map((item) => ({ day: item.day, value: item.value })), mongoBytes, mongoLimit);
        metrics.metric('wows_capacity_forecast_status', 'gauge', 'Capacity forecast status marker.', 1, { service: 'mongodb', kind: 'storage_bytes', status: forecast.status });
        if (forecast.daysToExhaustion !== null) {
          metrics.metric('wows_capacity_projected_days_to_exhaustion', 'gauge', 'Projected days until configured capacity is exhausted.', forecast.daysToExhaustion, { service: 'mongodb', kind: 'storage_bytes' });
        }
      }
    }

    try {
      const { control } = await backupDatabases();
      const [completed, latest] = await Promise.all([
        control.collection(BACKUP_RUN_COLLECTION).findOne({ status: 'completed' }, { sort: { completedAt: -1 } }),
        control.collection(BACKUP_RUN_COLLECTION).findOne({}, { sort: { startedAt: -1 } }),
      ]);
      if (completed?.completedAt) {
        metrics.metric('wows_backup_last_success_timestamp_seconds', 'gauge', 'Unix timestamp of the last verified backup.', new Date(completed.completedAt).getTime() / 1_000);
      }
      metrics.metric('wows_backup_last_run_status', 'gauge', 'Latest backup result: 1 completed, 0 failed, -1 in progress.', latest?.status === 'completed' ? 1 : latest?.status === 'failed' ? 0 : -1);
    } catch {
      metrics.metric('wows_backup_last_run_status', 'gauge', 'Latest backup result: 1 completed, 0 failed, -1 in progress.', -1);
    }
  }

  if (health.mongodb.health !== 1) {
    for (const provider of OBSERVED_PROVIDERS) {
      metrics.metric('wows_provider_quota_confidence', 'gauge', 'Quota confidence derived from fresh provider reports or durable request accounting.', 1, {
        provider,
        quota_confidence: 'unavailable',
      });
      if (EVIDENCE_OWNED_HEALTH.has(provider)) {
        metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy, 0 down, -1 stale or unavailable, -2 not configured.', configured(provider) ? -1 : -2, { service: provider });
      }
    }
  }

  const grafanaSeriesLimit = Number(process.env.GRAFANA_ACTIVE_SERIES_LIMIT ?? 10_000);
  metrics.metric('wows_capacity_limit', 'gauge', 'Configured capacity limit.', grafanaSeriesLimit, { service: 'grafana', kind: 'active_series_monthly' });

  const tursoData = health.turso.health === 1 && typeof health.turso.value === 'object' && health.turso.value !== null
    ? (health.turso.value as { series: number; candles: number; bytes: number })
    : undefined;

  if (tursoData) {
    metrics.metric('wows_turso_cached_candles', 'gauge', 'Total cached candle bars stored in Turso.', tursoData.candles);
    metrics.metric('wows_turso_cached_symbols', 'gauge', 'Total distinct symbol series stored in Turso.', tursoData.series);
    metrics.metric('wows_storage_bytes', 'gauge', 'Observed storage consumption in bytes.', tursoData.bytes, { service: 'turso' });
    if (health.mongodb.health === 1) {
      await Promise.all([
        setDurableGauge('wows_storage_bytes', tursoData.bytes, { service: 'turso' }),
        setDurableGauge('wows_turso_cached_candles', tursoData.candles),
        setDurableGauge('wows_turso_cached_symbols', tursoData.series),
      ]);
    }

    const tursoLimit = Number(process.env.WOWS_TURSO_STORAGE_LIMIT_BYTES ?? 9 * 1024 * 1024 * 1024); // 9 GB
    if (tursoLimit > 0) {
      metrics.metric('wows_capacity_current', 'gauge', 'Current use of a configured capacity.', tursoData.bytes, { service: 'turso', kind: 'storage_bytes' });
      metrics.metric('wows_capacity_limit', 'gauge', 'Configured capacity limit.', tursoLimit, { service: 'turso', kind: 'storage_bytes' });
      metrics.metric('wows_capacity_utilization_ratio', 'gauge', 'Current capacity utilization from zero to one.', tursoData.bytes / tursoLimit, { service: 'turso', kind: 'storage_bytes' });
      if (health.mongodb.health === 1) {
        const history = await ObservabilityDailyRollupModel.find({ metric: 'wows_storage_bytes', 'labels.service': 'turso' })
          .sort({ day: 1 })
          .limit(30)
          .select('day value')
          .lean();
        const forecast = forecastCapacity(history.map((item) => ({ day: item.day, value: item.value })), tursoData.bytes, tursoLimit);
        metrics.metric('wows_capacity_forecast_status', 'gauge', 'Capacity forecast status marker.', 1, { service: 'turso', kind: 'storage_bytes', status: forecast.status });
        if (forecast.daysToExhaustion !== null) {
          metrics.metric('wows_capacity_projected_days_to_exhaustion', 'gauge', 'Projected days until configured capacity is exhausted.', forecast.daysToExhaustion, { service: 'turso', kind: 'storage_bytes' });
        }
      }
    }
  }

  const redisData = health.redis.health === 1 && typeof health.redis.value === 'object' && health.redis.value !== null
    ? (health.redis.value as { keys: number })
    : undefined;

  if (redisData) {
    metrics.metric('wows_redis_keys', 'gauge', 'Total active keys stored in Upstash Redis.', redisData.keys);
    if (health.mongodb.health === 1) {
      await setDurableGauge('wows_redis_keys', redisData.keys);
    }
  }

  const mongoDefaultLimit = Number(process.env.WOWS_MONGODB_STORAGE_LIMIT_BYTES ?? 512 * 1024 * 1024);
  metrics.metric('wows_capacity_limit', 'gauge', 'Configured capacity limit.', mongoDefaultLimit, { service: 'mongodb', kind: 'storage_bytes' });
  const resendDailyLimit = Number(process.env.RESEND_DAILY_EMAIL_LIMIT ?? 100);
  metrics.metric('wows_capacity_limit', 'gauge', 'Configured capacity limit.', resendDailyLimit, { service: 'resend', kind: 'emails_daily' });
  const redisDailyLimit = Number(process.env.WOWS_REDIS_DAILY_COMMAND_LIMIT ?? 10_000);
  metrics.metric('wows_capacity_limit', 'gauge', 'Configured capacity limit.', redisDailyLimit, { service: 'redis', kind: 'commands_daily' });
  const redisStorageLimit = Number(process.env.WOWS_REDIS_STORAGE_LIMIT_BYTES ?? 256 * 1024 * 1024);
  metrics.metric('wows_capacity_limit', 'gauge', 'Configured capacity limit.', redisStorageLimit, { service: 'redis', kind: 'storage_bytes' });

  metrics.metric('wows_observability_scrape_timestamp_seconds', 'gauge', 'Unix timestamp of the latest authoritative snapshot.', Date.now() / 1_000, { service: 'observability_collector' });
  return metrics.render();
}
