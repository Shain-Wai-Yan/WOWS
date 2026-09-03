import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { forecastCapacity } from '../lib/observability/forecast.ts';
import { PrometheusDocument } from '../lib/observability/prometheus.ts';
import { sanitizeTelemetryAttributes, safeSpanName } from '../lib/observability/privacy.ts';
import { pseudonymizeActor } from '../lib/observability/store.ts';
import { PrometheusSnapshotCache } from '../lib/observability/snapshot-cache.ts';

test('pseudonyms are deterministic and do not expose the actor id', () => {
  const actor = 'better-auth-user-123';
  const first = pseudonymizeActor(actor, 'a-strong-test-secret-value');
  const second = pseudonymizeActor(actor, 'a-strong-test-secret-value');
  assert.equal(first, second);
  assert.equal(first.length, 64);
  assert.equal(first.includes(actor), false);
});

test('trace sanitizer drops PII, finance data, URLs, bodies, and raw errors', () => {
  const safe = sanitizeTelemetryAttributes({
    email: 'wolf@example.com',
    user_id: 'user-1',
    symbol: 'NVDA',
    portfolio: '$10,000',
    'http.url': 'https://wows.example/api?token=secret',
    'http.request.body': '{"prompt":"private"}',
    'exception.message': 'provider key leaked',
    'http.request.method': 'POST',
    'http.route': '/api/ai-analyst',
    'http.response.status_code': 200,
  });
  assert.deepEqual(safe, {
    'http.request.method': 'POST',
    'http.route': '/api/ai-analyst',
    'http.response.status_code': 200,
  });
  assert.equal(safeSpanName('POST /api/ai-analyst?token=secret', safe), 'POST /api/ai-analyst');
});

test('Prometheus output rejects unbounded labels', () => {
  const document = new PrometheusDocument();
  document.metric('wows_users', 'gauge', 'Current users.', 12, {
    service: 'nextjs',
    user_id: 'must-not-appear',
  } as never);
  const output = document.render();
  assert.match(output, /wows_users\{service="nextjs"\} 12/);
  assert.doesNotMatch(output, /user_id|must-not-appear/);
});

test('Prometheus histograms use fixed, bounded buckets', () => {
  const metrics = new PrometheusDocument();
  metrics.histogram('wows_worker_loop_duration_seconds', 'loop duration', [{ le: 1, count: 2 }, { le: 2, count: 3 }], 2.5, 3, { service: 'paper_worker' });
  const rendered = metrics.render();
  assert.match(rendered, /# TYPE wows_worker_loop_duration_seconds histogram/);
  assert.match(rendered, /wows_worker_loop_duration_seconds_bucket\{service="paper_worker",le="1"\} 2/);
});

test('capacity forecasts require fourteen days and ignore non-growing usage', () => {
  const short = Array.from({ length: 13 }, (_, index) => ({ day: `2026-08-${String(index + 1).padStart(2, '0')}`, value: index }));
  assert.equal(forecastCapacity(short, 13, 100).status, 'insufficient_history');

  const growing = Array.from({ length: 14 }, (_, index) => ({ day: `2026-08-${String(index + 1).padStart(2, '0')}`, value: 10 + index * 2 }));
  const result = forecastCapacity(growing, 36, 100);
  assert.equal(result.status, 'projected');
  if (result.status === 'projected') assert.equal(Math.round(result.daysToExhaustion), 32);
});

test('snapshot cache collapses concurrent refreshes and retains the last good value', async () => {
  let calls = 0;
  let fail = false;
  const cache = new PrometheusSnapshotCache(async () => {
    calls += 1;
    await Promise.resolve();
    if (fail) throw new Error('expected test failure');
    return 'wows_users 12\n';
  }, 60_000);

  await Promise.all([cache.refresh(), cache.refresh()]);
  assert.equal(calls, 1);
  assert.equal(await cache.snapshot(), 'wows_users 12\n');

  fail = true;
  await cache.refresh();
  assert.equal(await cache.snapshot(), 'wows_users 12\n');
  assert.equal(cache.status().lastCollectionSucceeded, false);
});

test('Northflank free-tier image embeds Alloy without enabling it by default', async () => {
  const [dockerfile, supervisor, alloy, worker] = await Promise.all([
    readFile(join(process.cwd(), 'services/paper-trading-worker/Dockerfile'), 'utf8'),
    readFile(join(process.cwd(), 'services/paper-trading-worker/src/supervisor.mjs'), 'utf8'),
    readFile(join(process.cwd(), 'observability/alloy/config.embedded.alloy'), 'utf8'),
    readFile(join(process.cwd(), 'services/paper-trading-worker/src/index.ts'), 'utf8'),
  ]);
  assert.match(dockerfile, /FROM grafana\/alloy:/);
  assert.match(dockerfile, /src\/supervisor\.mjs/);
  assert.match(supervisor, /OBSERVABILITY_EMBEDDED_ENABLED/);
  assert.match(supervisor, /GOMEMLIMIT/);
  assert.match(supervisor, /paper trading remains online while telemetry restarts/);
  assert.match(alloy, /metrics_path = "\/metrics\/product"/);
  assert.equal((alloy.match(/honor_labels = true/g) ?? []).length, 3);
  assert.match(worker, /url\.pathname === '\/metrics\/product'/);
});

test('durable gauges are typed and cannot be re-emitted as Prometheus counters', async () => {
  const [model, store, exporter] = await Promise.all([
    readFile(join(process.cwd(), 'database/models/observability.model.ts'), 'utf8'),
    readFile(join(process.cwd(), 'lib/observability/store.ts'), 'utf8'),
    readFile(join(process.cwd(), 'lib/observability/product-metrics.ts'), 'utf8'),
  ]);
  assert.match(model, /metricType: 'counter' \| 'gauge'/);
  assert.match(store, /metricType: 'counter'/);
  assert.match(store, /metricType: 'gauge'/);
  assert.match(exporter, /counter\.metricType !== 'counter'/);
  assert.match(exporter, /counter\.metric\.endsWith\('_total'\)/);
});

test('all Grafana dashboards are valid JSON and inventory names every WOWS component', async () => {
  const directory = join(process.cwd(), 'observability/grafana/dashboards');
  const files = (await readdir(directory)).filter((file) => file.endsWith('.json'));
  assert.equal(files.length, 7);
  for (const file of files) JSON.parse(await readFile(join(directory, file), 'utf8'));

  const inventory = await readFile(join(process.cwd(), 'lib/observability/product-metrics.ts'), 'utf8');
  for (const component of [
    'nextjs', 'react', 'typescript', 'mongodb', 'mongoose', 'turso', 'redis', 'tradingview',
    'finnhub', 'yahoo_finance', 'alpaca', 'binance', 'coingecko', 'cloudflare', 'vercel',
    'northflank', 'inngest', 'resend', 'gemini', 'groq', 'authentication', 'paper_trading',
    'alerts', 'live_streaming', 'email_queue', 'warm_cache', 'database_backup',
  ]) assert.match(inventory, new RegExp(`['"]${component}['"]`));
});

test('founder dashboard has stable data sources and semantic presentation', async () => {
  const path = join(process.cwd(), 'observability/grafana/dashboards/wows-control-center.json');
  const dashboard = JSON.parse(await readFile(path, 'utf8'));
  const variables = Object.fromEntries(dashboard.templating.list.map((item: { name: string }) => [item.name, item]));
  assert.equal(variables.DS_PROMETHEUS.current.value, 'grafanacloud-wows-prom');
  assert.equal(variables.DS_GRAFANA_USAGE.current.value, 'grafanacloud-usage');

  // Panel titles reflect the dashboard's current naming (title was "Healthy Services" in an earlier draft;
  // the shipped panel is "Services Healthy"). Use the actual shipped title here.
  const panels = Object.fromEntries(dashboard.panels.map((item: { title: string }) => [item.title, item]));
  assert.equal(panels['Services Healthy'].targets[0].expr, 'count(max by (service) (wows_service_health) == 1)');
  // Active Alerts is a product/business metric — purple-family fixed colour, colorMode: value.
  assert.equal(panels['Active Alerts'].options.colorMode, 'value');
  // Backup Age must escalate green → amber → red through its SLO windows.
  const backupSteps = panels['Backup Age'].fieldConfig.defaults.thresholds.steps;
  assert.ok(backupSteps.length >= 3, 'Backup Age needs at least 3 threshold steps');
  assert.ok(['green', '#3FC16A'].includes(backupSteps[0].color), 'First step (fresh) should be green');
  assert.deepEqual(
    panels['Service Health · 24h'].fieldConfig.defaults.mappings[0].options['-1'].text,
    'Unavailable',
  );
  // Provider Quota Confidence table: colour-background cells, Value column excluded.
  const confPanel = panels['Provider Quota Confidence'];
  assert.equal(confPanel.transformations[1].options.excludeByName.Value, true);
  const cellOptions = confPanel.fieldConfig.overrides[0].properties.find(
    (p: { id: string }) => p.id === 'custom.cellOptions',
  );
  assert.equal(cellOptions?.value?.type, 'color-background');
  assert.equal(dashboard.panels.filter((item: { type: string }) => item.type === 'row').length, 5);
});

test('account deletion records its durable count before the destructive cascade', async () => {
  const source = await readFile(join(process.cwd(), 'lib/actions/profile.actions.ts'), 'utf8');
  const metric = source.indexOf('recordAccountDeletion(userId)');
  const cascade = source.indexOf('Watchlist.deleteMany({ userId })');
  assert.ok(metric > 0 && cascade > metric);
});
