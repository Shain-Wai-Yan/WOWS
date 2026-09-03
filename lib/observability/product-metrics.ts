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
import { setDurableGauge } from './store.ts';
import { forecastCapacity } from './forecast.ts';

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

const QUOTA_CONFIDENCE: Record<string, 'reported' | 'estimated' | 'unavailable'> = {
  finnhub: 'estimated',
  yahoo_finance: 'unavailable',
  alpaca: 'unavailable',
  binance: 'reported',
  coingecko: 'reported',
  cloudflare: 'reported',
  inngest: 'reported',
  resend: 'reported',
  gemini: 'estimated',
  groq: 'estimated',
  turso: 'reported',
  redis: 'reported',
  grafana: 'reported',
};

// These services publish their own live state from the worker that owns the
// connection. Emitting a second "unavailable" series here would make the
// service catalog ambiguous after Prometheus adds its scrape-job labels.
const WORKER_OWNED_HEALTH = new Set(['nextjs', 'finnhub', 'binance', 'paper_trading', 'alerts', 'live_streaming']);

function configured(component: string): boolean {
  const keys = CONFIG_KEYS[component];
  if (!keys) return true;
  if (keys.length === 0) return true;
  return keys.every((key) => Boolean(process.env[key]));
}

function versionOf(packageName: string, pkg: PackageManifest): string {
  if (!packageName) return 'app';
  return (pkg.dependencies?.[packageName] ?? pkg.devDependencies?.[packageName] ?? 'unknown').replace(/^[^0-9]*/, '') || 'unknown';
}

async function dependencyHealth(): Promise<{ nextjs: number; mongodb: number; redis: number; turso: number; mongoBytes?: number }> {
  let nextjs = configured('nextjs') ? 0 : -2;
  let mongodb = 0;
  let redis = configured('redis') ? 0 : -2;
  let turso = configured('turso') ? 0 : -2;
  let mongoBytes: number | undefined;

  if (configured('nextjs')) {
    try {
      const response = await fetch(process.env.WOWS_PUBLIC_HEALTH_URL!, {
        method: 'HEAD',
        signal: AbortSignal.timeout(5_000),
        redirect: 'follow',
      });
      nextjs = response.ok ? 1 : 0;
    } catch {
      nextjs = 0;
    }
  }

  try {
    const mongoose = await connectToDatabase();
    const db = mongoose.connection.db;
    if (!db) throw new Error('not connected');
    await db.command({ ping: 1 });
    const stats = await db.command({ dbStats: 1, scale: 1 }).catch(() => null);
    mongoBytes = typeof stats?.storageSize === 'number' ? stats.storageSize : undefined;
    mongodb = 1;
  } catch {
    mongodb = 0;
  }

  const redisClient = getRedis();
  if (redisClient) {
    try {
      await redisClient.ping();
      redis = 1;
    } catch {
      redis = 0;
    }
  }

  const tursoClient = warmStore();
  if (tursoClient) {
    try {
      await tursoClient.execute('SELECT 1');
      turso = 1;
    } catch {
      turso = 0;
    }
  }

  return { nextjs, mongodb, redis, turso, mongoBytes };
}

export async function collectProductMetrics(): Promise<string> {
  const metrics = new PrometheusDocument();
  const pkg = manifest();
  const now = new Date();
  const dayAgo = new Date(now.getTime() - DAY_MS);

  const health = await dependencyHealth();
  metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy, 0 down, -1 unavailable, -2 not configured.', health.nextjs, { service: 'nextjs' });
  metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy, 0 down, -1 unavailable, -2 not configured.', health.mongodb, { service: 'mongodb' });
  metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy, 0 down, -1 unavailable, -2 not configured.', health.redis, { service: 'redis' });
  metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy, 0 down, -1 unavailable, -2 not configured.', health.turso, { service: 'turso' });

  for (const [component, category, kind, packageName] of COMPONENTS) {
    metrics.metric('wows_component_info', 'gauge', 'WOWS deployed component inventory.', 1, {
      component,
      category,
      kind,
      version: versionOf(packageName, pkg),
    });
    metrics.metric('wows_component_configured', 'gauge', 'Whether a WOWS component is configured.', configured(component) ? 1 : 0, { component });
    if (!(component in health) && !WORKER_OWNED_HEALTH.has(component) && ['runtime', 'external'].includes(kind)) {
      metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy, 0 down, -1 unavailable, -2 not configured.', configured(component) ? -1 : -2, { service: component });
    }
  }

  for (const [provider, confidence] of Object.entries(QUOTA_CONFIDENCE)) {
    metrics.metric('wows_provider_quota_confidence', 'gauge', 'Quota confidence marker; the label is authoritative.', 1, {
      provider,
      quota_confidence: confidence,
    });
  }

  if (health.mongodb === 1) {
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
      durableCounters,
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
      ObservabilityCounterModel.find().lean(),
    ]);

    metrics.metric('wows_users', 'gauge', 'Current authoritative WOWS user count.', users);
    metrics.metric('wows_sessions_active', 'gauge', 'Recently active authenticated sessions.', activeSessions, { window: '24h' });
    metrics.metric('wows_product_active_users', 'gauge', 'Pseudonymous users with meaningful product activity.', meaningfulUsers.length, { window: '24h' });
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
      setDurableGauge('wows_product_active_users', meaningfulUsers.length, { window: '24h' }),
    ]);

    if (health.mongoBytes !== undefined) {
      metrics.metric('wows_storage_bytes', 'gauge', 'Observed storage consumption in bytes.', health.mongoBytes, { service: 'mongodb' });
      await setDurableGauge('wows_storage_bytes', health.mongoBytes, { service: 'mongodb' });
      const mongoLimit = Number(process.env.WOWS_MONGODB_STORAGE_LIMIT_BYTES ?? 0);
      if (mongoLimit > 0) {
        metrics.metric('wows_capacity_current', 'gauge', 'Current use of a configured capacity.', health.mongoBytes, { service: 'mongodb', kind: 'storage_bytes' });
        metrics.metric('wows_capacity_limit', 'gauge', 'Configured capacity limit.', mongoLimit, { service: 'mongodb', kind: 'storage_bytes' });
        metrics.metric('wows_capacity_utilization_ratio', 'gauge', 'Current capacity utilization from zero to one.', health.mongoBytes / mongoLimit, { service: 'mongodb', kind: 'storage_bytes' });
        const history = await ObservabilityDailyRollupModel.find({ metric: 'wows_storage_bytes', 'labels.service': 'mongodb' })
          .sort({ day: 1 })
          .limit(30)
          .select('day value')
          .lean();
        const forecast = forecastCapacity(history.map((item) => ({ day: item.day, value: item.value })), health.mongoBytes, mongoLimit);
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

  const grafanaSeriesLimit = Number(process.env.GRAFANA_ACTIVE_SERIES_LIMIT ?? 10_000);
  metrics.metric('wows_capacity_limit', 'gauge', 'Configured capacity limit.', grafanaSeriesLimit, { service: 'grafana', kind: 'active_series_monthly' });
  metrics.metric('wows_observability_scrape_timestamp_seconds', 'gauge', 'Unix timestamp of the latest authoritative snapshot.', Date.now() / 1_000, { service: 'observability_collector' });
  return metrics.render();
}
