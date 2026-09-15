import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { forecastCapacity } from '../lib/observability/forecast.ts';
import { countMeaningfulUsers } from '../lib/observability/meaningful-users.ts';
import { PrometheusDocument } from '../lib/observability/prometheus.ts';
import { sanitizeTelemetryAttributes, safeSpanName } from '../lib/observability/privacy.ts';
import { pseudonymizeActor, pseudonymizeConfiguredActor } from '../lib/observability/store.ts';
import { PrometheusSnapshotCache } from '../lib/observability/snapshot-cache.ts';
import { numericHeader, normalizeProvider, normalizeQuotaKind, resolveProviderEvidence } from '../lib/observability/provider-evidence.ts';
import { runBoundedProbe } from '../lib/observability/probe.ts';

test('pseudonyms are deterministic and do not expose the actor id', () => {
  const actor = 'better-auth-user-123';
  const first = pseudonymizeActor(actor, 'a-strong-test-secret-value');
  const second = pseudonymizeActor(actor, 'a-strong-test-secret-value');
  assert.equal(first, second);
  assert.equal(first.length, 64);
  assert.equal(first.includes(actor), false);
  assert.equal(
    pseudonymizeConfiguredActor(actor, undefined, 'a-strong-auth-secret-value'),
    pseudonymizeActor(actor, 'a-strong-auth-secret-value'),
  );
  assert.equal(pseudonymizeConfiguredActor(actor, undefined, 'too-short'), undefined);
});

test('one user performing several meaningful actions and trading counts once', () => {
  const secret = 'stable-observability-secret-value';
  const user = pseudonymizeActor('user-1', secret);

  assert.equal(countMeaningfulUsers({
    // These represent paper order, watchlist add, and watchlist remove events.
    eventActorHashes: [user, user, user],
    // The trade collection contains the same user, pseudonymized with the same key.
    activeTraderHashes: [user],
    activeTraderCount: 1,
    registeredUserCount: 19,
  }), 1);
});

test('meaningful-user union counts different users and cannot exceed accounts', () => {
  const secret = 'stable-observability-secret-value';
  const first = pseudonymizeActor('user-1', secret);
  const second = pseudonymizeActor('user-2', secret);

  assert.equal(countMeaningfulUsers({
    eventActorHashes: [first],
    activeTraderHashes: [second],
    activeTraderCount: 1,
    registeredUserCount: 19,
  }), 2);
  assert.equal(countMeaningfulUsers({
    eventActorHashes: [first, second],
    activeTraderHashes: [first, second],
    activeTraderCount: 2,
    registeredUserCount: 1,
  }), 1);
});

test('missing trader pseudonyms use a conservative count without double-counting', () => {
  assert.equal(countMeaningfulUsers({
    eventActorHashes: ['known-event-user'],
    activeTraderHashes: [],
    activeTraderCount: 1,
    registeredUserCount: 19,
  }), 1);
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

test('provider evidence never fabricates health or reported quota confidence', () => {
  const now = 2_000_000;
  assert.deepEqual(resolveProviderEvidence({ configured: false }, now), {
    health: -2,
    quotaConfidence: 'unavailable',
  });
  assert.deepEqual(resolveProviderEvidence({ configured: true, estimatedRequests: 4 }, now), {
    health: -1,
    quotaConfidence: 'estimated',
  });
  assert.deepEqual(resolveProviderEvidence({
    configured: true,
    lastAttemptSeconds: now - 20,
    lastSuccessSeconds: now - 30,
    lastFailureSeconds: now - 20,
    reportedQuotaAtSeconds: now - 60,
  }, now), {
    health: 0,
    quotaConfidence: 'reported',
  });
  assert.equal(resolveProviderEvidence({
    configured: true,
    lastAttemptSeconds: now - 60,
    lastSuccessSeconds: now - 60,
  }, now).health, 1);
  assert.equal(resolveProviderEvidence({
    configured: true,
    lastAttemptSeconds: now - 3_600,
    lastSuccessSeconds: now - 3_600,
  }, now).health, -1);
});

test('provider response headers are parsed case-insensitively and safely', () => {
  assert.equal(numericHeader({ 'RateLimit-Limit': '10' }, 'ratelimit-limit'), 10);
  assert.equal(numericHeader({ 'x-resend-daily-quota': '7' }, 'x-resend-daily-quota'), 7);
  assert.equal(numericHeader({ 'x-resend-daily-quota': 'secret' }, 'x-resend-daily-quota'), undefined);
  assert.equal(numericHeader(null, 'ratelimit-limit'), undefined);
});

test('provider and quota labels collapse unexpected values to bounded buckets', () => {
  assert.equal(normalizeProvider('Gemini'), 'gemini');
  assert.equal(normalizeProvider('tenant-123-secret-provider'), 'other');
  assert.equal(normalizeQuotaKind('emails_daily_e_mail'), 'emails_daily_e_mail');
  assert.equal(normalizeQuotaKind('customer-specific-plan'), 'other');
});

test('dependency probes are bounded, isolated, and distinguish missing configuration', async () => {
  assert.deepEqual(await runBoundedProbe(false, 10, async () => true), { health: -2 });
  const healthy = await runBoundedProbe(true, 50, async () => 'ok');
  assert.equal(healthy.health, 1);
  assert.equal(healthy.value, 'ok');
  const failed = await runBoundedProbe(true, 50, async () => { throw new Error('private upstream error'); });
  assert.equal(failed.health, 0);
  const timedOut = await runBoundedProbe(true, 5, () => new Promise(() => {}));
  assert.equal(timedOut.health, 0);
  assert.ok((timedOut.durationSeconds ?? 0) >= 0.005);
  assert.ok((timedOut.durationSeconds ?? 0) < 0.5);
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

test('provider telemetry records durable freshness and reported quota evidence', async () => {
  const [store, exporter] = await Promise.all([
    readFile(join(process.cwd(), 'lib/observability/store.ts'), 'utf8'),
    readFile(join(process.cwd(), 'lib/observability/product-metrics.ts'), 'utf8'),
  ]);
  assert.match(store, /wows_provider_last_attempt_timestamp_seconds/);
  assert.match(store, /wows_provider_last_success_timestamp_seconds/);
  assert.match(store, /wows_provider_last_failure_timestamp_seconds/);
  assert.match(store, /wows_provider_quota_reported_timestamp_seconds/);
  assert.doesNotMatch(exporter, /const QUOTA_CONFIDENCE/);
  assert.match(exporter, /resolveProviderEvidence/);
  assert.match(exporter, /wows_provider_requests_window/);
});

test('quota alerts consume only fresh provider-reported utilization', async () => {
  const [recordingRules, alerts] = await Promise.all([
    readFile(join(process.cwd(), 'observability/grafana/rules/wows-recording-rules.yaml'), 'utf8'),
    readFile(join(process.cwd(), 'observability/grafana/rules/wows-alerts.yaml'), 'utf8'),
  ]);
  assert.match(recordingRules, /wows_provider_quota_utilization_ratio/);
  assert.match(recordingRules, /quota_confidence="reported"/);
  assert.match(alerts, /WOWSProductTelemetryStale/);
  assert.match(alerts, /WOWSObservedProviderDown/);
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

test('professional Grafana suite has bounded queries and collision-free layouts', async () => {
  const directory = join(process.cwd(), 'observability/grafana/dashboards');
  const files = (await readdir(directory)).filter((file) => file.endsWith('.json'));
  const metricSources = (await Promise.all([
    'lib/observability/product-metrics.ts',
    'lib/observability/store.ts',
    'lib/better-auth/auth.ts',
    'services/paper-trading-worker/src/index.ts',
    'services/stream-worker/src/index.ts',
    'observability/grafana/rules/wows-recording-rules.yaml',
  ].map((file) => readFile(join(process.cwd(), file), 'utf8')))).join('\n');

  for (const file of files) {
    const dashboard = JSON.parse(await readFile(join(directory, file), 'utf8'));
    const ids = new Set<number>();
    const variables = new Set(dashboard.templating.list.map((item: { name: string }) => item.name));
    assert.ok(variables.has('DS_PROMETHEUS'));
    assert.ok(variables.has('DS_GRAFANA_USAGE'));

    for (const panel of dashboard.panels) {
      assert.ok(!ids.has(panel.id), `${file} repeats panel id ${panel.id}`);
      ids.add(panel.id);
      assert.ok(panel.gridPos.x >= 0 && panel.gridPos.x + panel.gridPos.w <= 24);
      if (!panel.targets?.length) continue;
      assert.equal(panel.targets.length, 1, `${file}/${panel.title} should use one query`);
      assert.ok(panel.description, `${file}/${panel.title} needs a description`);
      if (panel.type === 'timeseries' || panel.type === 'state-timeline') {
        assert.ok(panel.maxDataPoints <= 600);
        assert.equal(panel.targets[0].interval, '1m');
      }
      for (const metric of panel.targets[0].expr.match(/\b(?:wows(?:_|:)[a-zA-Z0-9_:]+|grafanacloud_[a-zA-Z0-9_:]+)\b/g) ?? []) {
        if (metric.startsWith('grafanacloud_')) continue;
        assert.ok(metricSources.includes(metric), `${file}/${panel.title} references unknown metric ${metric}`);
      }
    }

    for (let left = 0; left < dashboard.panels.length; left += 1) {
      const a = dashboard.panels[left].gridPos;
      for (let right = left + 1; right < dashboard.panels.length; right += 1) {
        const b = dashboard.panels[right].gridPos;
        const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        assert.equal(overlap, false, `${file} has overlapping panels`);
      }
    }
  }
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
    panels['Operational Service Status'].fieldConfig.defaults.mappings[0].options['-1'].text,
    'Unavailable',
  );
  // Quota Evidence table shows only usable quota evidence, not a provider health verdict.
  const confPanel = panels['Quota Evidence'];
  assert.match(confPanel.targets[0].expr, /quota_confidence=~"reported\|estimated"/);
  assert.equal(confPanel.transformations[1].options.excludeByName.Value, true);
  const cellOptions = confPanel.fieldConfig.overrides[0].properties.find(
    (p: { id: string }) => p.id === 'custom.cellOptions',
  );
  assert.equal(cellOptions?.value?.type, 'color-background');
  assert.equal(dashboard.panels.filter((item: { type: string }) => item.type === 'row').length, 7);
  assert.equal(panels['Turso Candles Cached'].targets[0].expr, 'wows_turso_cached_candles');
  assert.equal(panels['Redis Active Keys'].targets[0].expr, 'wows_redis_keys');
  assert.equal(panels['Resend Emails Today'].targets[0].expr, 'wows_emails_sent_today');
  assert.equal(
    panels['Provider Health Evidence · 24h'].targets[0].expr,
    'max by (service) (wows_service_health{service=~"alpaca|coingecko|resend|gemini|groq"}) > -2',
  );
  assert.match(panels['Provider Last Success Age'].targets[0].expr, /wows_provider_last_success_timestamp_seconds/);
  assert.match(panels['Provider Requests · UTC Day'].targets[0].expr, /wows_provider_requests_window/);
});

test('specialized dashboards expose Phase 2 provider and probe evidence', async () => {
  const directory = join(process.cwd(), 'observability/grafana/dashboards');
  const ai = JSON.parse(await readFile(join(directory, 'wows-ai-providers.json'), 'utf8'));
  const infrastructure = JSON.parse(await readFile(join(directory, 'wows-infrastructure.json'), 'utf8'));
  const aiExpressions = ai.panels.map((item: { targets?: Array<{ expr: string }> }) => item.targets?.[0]?.expr ?? '');
  const infrastructureExpressions = infrastructure.panels.map((item: { targets?: Array<{ expr: string }> }) => item.targets?.[0]?.expr ?? '');
  assert.ok(aiExpressions.some((expr: string) => expr.includes('wows_provider_quota_utilization_ratio')));
  assert.ok(aiExpressions.some((expr: string) => expr.includes('wows_provider_last_success_timestamp_seconds')));
  assert.ok(infrastructureExpressions.some((expr: string) => expr.includes('wows_service_probe_duration_seconds')));
  assert.ok(infrastructureExpressions.some((expr: string) => expr.includes('wows_service_last_checked_timestamp_seconds')));
  assert.ok(infrastructureExpressions.some((expr: string) => expr.includes('wows_turso_cached_candles')));
  assert.ok(infrastructureExpressions.some((expr: string) => expr.includes('wows_redis_keys')));
});

test('account deletion records telemetry only after the transaction commits', async () => {
  const source = await readFile(join(process.cwd(), 'lib/actions/profile.actions.ts'), 'utf8');
  const metric = source.indexOf('await recordAccountDeletion(userId)');
  const cascade = source.indexOf('Watchlist.deleteMany({ userId }');
  assert.ok(cascade > 0 && metric > cascade);
});
