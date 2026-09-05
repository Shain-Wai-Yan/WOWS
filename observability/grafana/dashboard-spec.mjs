import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const output = join(here, 'dashboards');
mkdirSync(output, { recursive: true });

const datasource = { type: 'prometheus', uid: '${DS_PROMETHEUS}' };
const usageDatasource = { type: 'prometheus', uid: '${DS_GRAFANA_USAGE}' };
let panelId = 0;

const palette = {
  brand: [{ color: 'purple' }],
  neutral: [{ color: 'blue' }],
  healthyCount: [{ color: 'red' }, { color: 'green', value: 1 }],
  health: [{ color: 'dark-red' }, { color: 'red', value: 0 }, { color: 'green', value: 1 }],
  utilization: [{ color: 'green' }, { color: 'orange', value: 0.7 }, { color: 'red', value: 0.9 }],
  freshness: [{ color: 'green' }, { color: 'orange', value: 86400 }, { color: 'red', value: 129600 }],
  collectorFreshness: [{ color: 'green' }, { color: 'orange', value: 300 }, { color: 'red', value: 900 }],
  providerFreshness: [{ color: 'green' }, { color: 'orange', value: 900 }, { color: 'red', value: 3600 }],
  info: [{ color: 'blue' }],
};

const quotaMappings = [{
  type: 'value',
  options: {
    reported: { text: 'REPORTED', color: 'green' },
    estimated: { text: 'ESTIMATED', color: 'orange' },
    unavailable: { text: 'UNAVAILABLE', color: 'gray' },
  },
}];

const healthMappings = [{
  type: 'value',
  options: {
    '-2': { text: 'Not configured', color: 'gray' },
    '-1': { text: 'Unavailable', color: 'gray' },
    0: { text: 'Down', color: 'red' },
    1: { text: 'Healthy', color: 'green' },
  },
}];

function tableTransformations(renameValue = 'Value') {
  return [
    { id: 'labelsToFields', options: { mode: 'columns' } },
    {
      id: 'organize',
      options: {
        excludeByName: { Time: true, '__name__': true, instance: true, job: true },
        indexByName: {},
        renameByName: { Value: renameValue },
      },
    },
  ];
}

function quotaTransformations() {
  return [
    { id: 'labelsToFields', options: { mode: 'columns' } },
    {
      id: 'organize',
      options: {
        excludeByName: { Time: true, Value: true, '__name__': true, instance: true, job: true },
        indexByName: { provider: 0, quota_confidence: 1 },
        renameByName: { provider: 'Provider', quota_confidence: 'Confidence' },
      },
    },
  ];
}

function capacityLegendTransformations() {
  return [
    { id: 'renameByRegex', options: { regex: '/.*requests_per_second_email.*/i', renamePattern: 'Resend Account A · Rate Limit (req/sec)' } },
    { id: 'renameByRegex', options: { regex: '/.*requests_per_second_e_mail.*/i', renamePattern: 'Resend Account B · Rate Limit (req/sec)' } },
    { id: 'renameByRegex', options: { regex: '/.*emails_daily_email.*/i', renamePattern: 'Resend Account A · Daily Emails (100 Allowance)' } },
    { id: 'renameByRegex', options: { regex: '/.*emails_daily_e_mail.*/i', renamePattern: 'Resend Account B · Daily Emails (100 Allowance)' } },
    { id: 'renameByRegex', options: { regex: '/.*emails_daily.*/i', renamePattern: 'Resend · Daily Email Allowance (100)' } },
    { id: 'renameByRegex', options: { regex: '/.*emails_monthly_email.*/i', renamePattern: 'Resend Account A · Monthly Emails' } },
    { id: 'renameByRegex', options: { regex: '/.*emails_monthly_e_mail.*/i', renamePattern: 'Resend Account B · Monthly Emails' } },
    { id: 'renameByRegex', options: { regex: '/.*mongodb.*storage_bytes.*/i', renamePattern: 'MongoDB Atlas · 512 MB Storage Allowance' } },
    { id: 'renameByRegex', options: { regex: '/.*turso.*storage_bytes.*/i', renamePattern: 'Turso SQLite · 9 GB Storage Allowance' } },
    { id: 'renameByRegex', options: { regex: '/.*redis.*commands_daily.*/i', renamePattern: 'Upstash Redis · 10k Daily Commands' } },
  ];
}

function panel(title, expr, x, y, w = 6, h = 5, type = 'stat', unit = 'short', config = {}, source = datasource) {
  panelId += 1;
  const {
    description,
    thresholds = type === 'bargauge' ? palette.utilization : palette.neutral,
    mappings = [],
    noValue = type === 'stat' ? 'No data' : undefined,
    transformations = type === 'table' ? tableTransformations() : [],
    legendFormat = '{{service}}{{provider}}{{status}}{{feature}}{{outcome}}',
    colorMode = type === 'stat' ? 'background' : undefined,
    graphMode = type === 'stat' ? 'none' : undefined,
    decimals,
    fieldOverrides = [],
    custom = {},
    ...panelOptions
  } = config;
  const isTimeSeries = type === 'timeseries' || type === 'state-timeline';
  const isTable = type === 'table';
  return {
    id: panelId,
    title,
    type,
    description,
    datasource: source,
    gridPos: { x, y, w, h },
    targets: [{
      refId: 'A',
      datasource: source,
      expr,
      instant: !isTimeSeries,
      range: isTimeSeries,
      format: isTable ? 'table' : 'time_series',
      legendFormat,
      interval: '1m',
    }],
    maxDataPoints: isTimeSeries ? 600 : 100,
    fieldConfig: {
      defaults: {
        unit,
        noValue,
        color: { mode: isTimeSeries ? 'palette-classic' : 'thresholds' },
        thresholds: { mode: 'absolute', steps: thresholds },
        mappings,
        decimals,
      ...(type === 'timeseries' ? {
          custom: {
            axisCenteredZero: false,
            axisColorMode: 'text',
            axisLabel: '',
            axisPlacement: 'auto',
            barAlignment: 0,
            drawStyle: 'line',
            fillOpacity: 12,
            gradientMode: 'opacity',
            hideFrom: { legend: false, tooltip: false, viz: false },
            lineInterpolation: 'smooth',
            lineWidth: 2,
            pointSize: 5,
            scaleDistribution: { type: 'linear' },
            showPoints: 'never',
            spanNulls: false,
            stacking: { group: 'A', mode: 'none' },
            thresholdsStyle: { mode: 'off' },
            ...custom,
          },
        } : {}),
      },
      overrides: fieldOverrides,
    },
    transformations,
    options: {
      ...(type === 'stat' ? {
        colorMode,
        graphMode,
        justifyMode: 'auto',
        reduceOptions: { calcs: ['lastNotNull'], fields: '', values: false },
        textMode: 'auto',
        wideLayout: true,
      } : {}),
      ...(type === 'table' ? { cellHeight: 'sm', showHeader: true } : {}),
      ...(type === 'bargauge' ? { displayMode: 'gradient', minVizHeight: 10, minVizWidth: 0, orientation: 'horizontal', showUnfilled: true } : {}),
      ...(type === 'state-timeline' ? {
        alignValue: 'left',
        legend: { calcs: [], displayMode: 'list', placement: 'bottom', showLegend: false },
        mergeValues: true,
        rowHeight: 0.72,
        showValue: 'never',
        tooltip: { mode: 'single', sort: 'none' },
      } : {}),
      ...(type === 'timeseries' ? {
        legend: { calcs: ['lastNotNull'], displayMode: 'table', placement: 'bottom', showLegend: true },
        tooltip: { mode: 'multi', sort: 'desc' },
      } : {}),
      ...panelOptions,
    },
  };
}

function row(title, y, collapsed = false) {
  panelId += 1;
  return {
    id: panelId,
    title,
    type: 'row',
    collapsed,
    gridPos: { x: 0, y, w: 24, h: 1 },
    panels: [],
  };
}

function textPanel(markdown, y, h = 3) {
  panelId += 1;
  return {
    id: panelId,
    title: '',
    type: 'text',
    gridPos: { x: 0, y, w: 24, h },
    options: {
      mode: 'markdown',
      content: markdown,
      code: { language: 'plaintext', showLineNumbers: false, showMiniMap: false },
    },
    transparent: true,
  };
}

function dashboard(uid, title, panels) {
  return {
    annotations: { list: [] },
    editable: true,
    fiscalYearStartMonth: 0,
    graphTooltip: 1,
    id: null,
    links: [{
      asDropdown: true,
      icon: 'external link',
      includeVars: true,
      keepTime: true,
      tags: ['wows'],
      targetBlank: false,
      title: 'WOWS dashboards',
      type: 'dashboards',
    }],
    panels,
    refresh: '1m',
    schemaVersion: 41,
    tags: ['wows', 'observability', uid],
    templating: {
      list: [
        {
          name: 'DS_PROMETHEUS',
          type: 'datasource',
          query: 'prometheus',
          regex: '/grafanacloud-wows-prom/',
          label: 'WOWS Metrics',
          current: { selected: true, text: 'grafanacloud-wows-prom', value: 'grafanacloud-wows-prom' },
          skipUrlSync: false,
        },
        {
          name: 'DS_GRAFANA_USAGE',
          type: 'datasource',
          query: 'prometheus',
          regex: '/grafanacloud-usage/',
          label: 'Grafana Usage',
          current: { selected: true, text: 'grafanacloud-usage', value: 'grafanacloud-usage' },
          skipUrlSync: false,
        },
        { name: 'GRAFANA_ACTIVE_SERIES_ALLOWANCE', type: 'constant', query: '10000', hide: 2 },
      ],
    },
    time: { from: 'now-24h', to: 'now' },
    timezone: 'browser',
    title,
    uid,
    version: 1,
  };
}

function validateDashboard(document) {
  const ids = new Set();
  for (const item of document.panels) {
    if (!Number.isInteger(item.id) || ids.has(item.id)) throw new Error(`${document.uid}: duplicate or invalid panel id ${item.id}`);
    ids.add(item.id);
    const position = item.gridPos;
    if (!position || ![position.x, position.y, position.w, position.h].every(Number.isInteger)) {
      throw new Error(`${document.uid}: invalid grid position for ${item.title || item.type}`);
    }
    if (position.x < 0 || position.y < 0 || position.w < 1 || position.h < 1 || position.x + position.w > 24) {
      throw new Error(`${document.uid}: out-of-bounds panel ${item.title || item.type}`);
    }
    if (item.targets?.length) {
      if (item.targets.length !== 1) throw new Error(`${document.uid}: panels must use one bounded query`);
      if (!item.description) throw new Error(`${document.uid}: missing description for ${item.title}`);
    }
  }

  for (let left = 0; left < document.panels.length; left += 1) {
    const a = document.panels[left].gridPos;
    for (let right = left + 1; right < document.panels.length; right += 1) {
      const b = document.panels[right].gridPos;
      const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      if (overlap) throw new Error(`${document.uid}: overlapping panels ${document.panels[left].title} and ${document.panels[right].title}`);
    }
  }
}

const definitions = [
  ['wows-control-center', 'WOWS Control Center', [
    textPanel('# WOWS Control Center\nLive product, dependency, provider, capacity, and telemetry evidence. **Green means observed healthy—not merely configured.**', 0),
    row('01 · Live Overview', 3),
    panel('Services Healthy', 'count(max by (service) (wows_service_health) == 1)', 0, 4, 4, 4, 'stat', 'short', {
      thresholds: palette.healthyCount, colorMode: 'background', decimals: 0,
      description: 'Runtime and external services currently reporting a healthy state.',
    }),
    panel('Users', 'wows_users', 4, 4, 4, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Authoritative user count from Better Auth records in MongoDB.' }),
    panel('Signed In · 24h', 'wows_sessions_active{window="24h"}', 8, 4, 4, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Authenticated sessions created or refreshed during the last 24 hours.' }),
    panel('Meaningful Users · 24h', 'wows_product_active_users{window="24h"}', 12, 4, 4, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Privacy-safe distinct actors who used a meaningful WOWS feature. Zero is a valid state.' }),
    panel('Paper Trades', 'wows_paper_trades_total', 16, 4, 4, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Authoritative cumulative paper-trade count.' }),
    panel('Active Alerts', 'wows_alerts{status="active"}', 20, 4, 4, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'User-created price alerts currently active. Zero is a valid state.' }),

    row('02 · Runtime Health', 8),
    panel('Operational Service Status', 'max by (service) (wows_service_health{service=~"nextjs|mongodb|redis|turso|paper_worker|stream_worker|observability_collector"})', 0, 9, 12, 8, 'table', 'short', {
      thresholds: palette.health, mappings: healthMappings, transformations: tableTransformations('State'),
      description: 'Current state of services that actively run WOWS. Component inventory and quota evidence are intentionally excluded.',
    }),
    panel('Provider Observations', 'max by (service) (wows_service_health{service=~"alpaca|coingecko|resend|gemini|groq"}) > -2', 12, 9, 6, 8, 'table', 'short', {
      thresholds: palette.health, mappings: healthMappings, transformations: tableTransformations('State'),
      description: 'Providers with observed request evidence. Providers with no evidence are omitted, rather than presented as broken.',
    }),
    panel('Quota Evidence', 'max by (provider, quota_confidence) (wows_provider_quota_confidence{quota_confidence=~"reported|estimated"})', 18, 9, 6, 8, 'table', 'short', {
      transformations: quotaTransformations(),
      fieldOverrides: [{
        matcher: { id: 'byName', options: 'Confidence' },
        properties: [
          { id: 'mappings', value: quotaMappings },
          { id: 'custom.align', value: 'center' },
          { id: 'custom.cellOptions', value: { type: 'color-background', mode: 'basic' } },
        ],
      }],
      description: 'Only providers with reported or estimated quota evidence are shown. This is not a service-health check.',
    }),

    row('03 · Product Activity', 17),
    panel('AI Requests · 24h', 'sum(increase(wows_ai_requests_total[24h])) by (provider,outcome)', 0, 18, 8, 6, 'timeseries', 'short', {
      legendFormat: '{{provider}} · {{outcome}}', description: 'AI request volume split by normalized provider and outcome.',
    }),
    panel('Worker Queue', 'sum(wows_worker_queue_depth) by (service,status)', 8, 18, 8, 6, 'timeseries', 'short', {
      legendFormat: '{{service}} · {{status}}', custom: { stacking: { group: 'A', mode: 'normal' } },
      description: 'Ready and claimed work shown as a stacked queue. Sustained growth indicates processing pressure.',
    }),
    panel('Provider Requests · UTC Day', 'sum by (provider) (wows_provider_requests_window{window="utc_day"})', 16, 18, 8, 6, 'bargauge', 'short', {
      thresholds: palette.info, description: 'Durable request accounting for the current UTC day.',
    }),

    row('04 · Reliability & Freshness', 24),
    panel('Provider Health Evidence · 24h', 'max by (service) (wows_service_health{service=~"alpaca|coingecko|resend|gemini|groq"}) > -2', 0, 25, 12, 7, 'state-timeline', 'short', {
      thresholds: palette.health, mappings: healthMappings, legendFormat: '{{service}}',
      description: 'Evidence-derived provider state. Providers with no request evidence are omitted.',
    }),
    panel('Provider Last Success Age', 'time() - max by (provider) (wows_provider_last_success_timestamp_seconds)', 12, 25, 6, 7, 'table', 's', {
      transformations: tableTransformations('Age'), thresholds: palette.providerFreshness,
      description: 'Seconds since each provider last completed a successful observed request.',
    }),
    panel('Backup Age', 'time() - wows_backup_last_success_timestamp_seconds', 18, 25, 6, 7, 'stat', 's', {
      thresholds: palette.freshness, colorMode: 'value', decimals: 1, noValue: 'No verified backup',
      description: 'Time since the most recent successfully completed backup.',
    }),

    row('05 · Capacity Risk', 32),
    panel('What Will Break First?', 'wows_capacity_projected_days_to_exhaustion', 0, 33, 12, 7, 'table', 'd', {
      description: 'Projected exhaustion requires an explicit configured limit and at least 14 daily observations.',
    }),
    panel('Capacity Utilization', 'topk(6, wows_capacity_utilization_ratio or wows_provider_quota_utilization_ratio)', 12, 33, 12, 7, 'bargauge', 'percentunit', {
      thresholds: palette.utilization, decimals: 0, noValue: 'No capacity evidence', legendFormat: '{{service}}{{provider}} · {{kind}}', transformations: capacityLegendTransformations(),
      description: 'The highest known infrastructure or provider quota utilizations. Per-resource detail is on Capacity & Growth.',
    }),

    row('06 · Storage & Email Allowances', 40),
    panel('Turso Candles Cached', 'wows_turso_cached_candles', 0, 41, 4, 4, 'stat', 'short', {
      thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Total historical candle bars cached in Turso SQLite.',
    }),
    panel('Turso Storage', 'wows_storage_bytes{service="turso"}', 4, 41, 5, 4, 'stat', 'bytes', {
      thresholds: palette.info, colorMode: 'value', description: 'Observed Turso candle cache storage consumption vs 9 GB allowance.',
    }),
    panel('MongoDB Storage', 'wows_storage_bytes{service="mongodb"}', 9, 41, 5, 4, 'stat', 'bytes', {
      thresholds: palette.info, colorMode: 'value', description: 'Observed MongoDB storage consumption vs 512 MB free tier allowance.',
    }),
    panel('Redis Active Keys', 'wows_redis_keys', 14, 41, 4, 4, 'stat', 'short', {
      thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Current active keys in Upstash Redis cache.',
    }),
    panel('Resend Emails Today', 'wows_emails_sent_today', 18, 41, 6, 4, 'stat', 'short', {
      thresholds: [{ color: 'green' }, { color: 'orange', value: 70 }, { color: 'red', value: 90 }],
      colorMode: 'value',
      decimals: 0,
      description: 'Total outbound emails sent today vs 100 daily free tier limit.',
    }),

    row('07 · Telemetry Budget', 45),
    panel('Grafana Active Series', 'grafanacloud_instance_active_series', 0, 46, 12, 5, 'stat', 'short', {
      thresholds: palette.info, colorMode: 'value', decimals: 0,
      description: 'Current active metric series billed by Grafana Cloud.',
    }, usageDatasource),
    panel('Series Allowance Used', 'grafanacloud_instance_active_series / ${GRAFANA_ACTIVE_SERIES_ALLOWANCE}', 12, 46, 12, 5, 'bargauge', 'percentunit', {
      thresholds: palette.utilization, description: 'Active series divided by the configured allowance.',
    }, usageDatasource),
  ]],
  ['wows-users-engagement', 'WOWS · Users & Engagement', [
    textPanel('# Users & Engagement\nAudience growth, authenticated activity, meaningful use, and feature adoption.', 0),
    row('01 · Audience Snapshot', 3),
    panel('Users', 'wows_users', 0, 4, 6, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Current authoritative user count.' }),
    panel('Verified Registrations', 'wows_registrations_total', 6, 4, 6, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Cumulative verified registrations.' }),
    panel('Signed In · 24h', 'wows_sessions_active{window="24h"}', 12, 4, 6, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Recently active authenticated sessions.' }),
    panel('Meaningful Users · 24h', 'wows_product_active_users{window="24h"}', 18, 4, 6, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Distinct privacy-safe actors using a meaningful feature.' }),
    row('02 · Engagement Mix', 8),
    panel('Meaningful Users Trend', 'wows_product_active_users{window="24h"}', 0, 9, 10, 7, 'timeseries', 'short', { legendFormat: 'active users', description: 'Rolling meaningful-user population.' }),
    panel('Feature Adoption · 24h', 'max by (feature) (wows_feature_active_users{window="24h"})', 10, 9, 14, 7, 'bargauge', 'short', { thresholds: palette.info, legendFormat: '{{feature}}', description: 'Distinct users per bounded product feature.' }),
    row('03 · Account Lifecycle', 16),
    panel('Registration Starts Trend', 'increase(wows_registration_starts_total[1h])', 0, 17, 12, 7, 'timeseries', 'short', { legendFormat: 'starts / hour', description: 'Hourly initial registration starts.' }),
    panel('Registrations Trend', 'increase(wows_registrations_total[1h])', 12, 17, 12, 7, 'timeseries', 'short', { legendFormat: 'registrations / hour', description: 'Hourly completed and verified registrations.' }),
    panel('Expired Registrations Trend', 'increase(wows_registration_expired_total[1h])', 0, 24, 12, 7, 'timeseries', 'short', { legendFormat: 'expirations / hour', description: 'Hourly expired unverified registrations.' }),
    panel('Account Deletions Trend', 'increase(wows_account_deletions_total[1h])', 12, 24, 12, 7, 'timeseries', 'short', { legendFormat: 'deletions / hour', description: 'Hourly completed account deletions.' }),
  ]],
  ['wows-trading-alerts', 'WOWS · Paper Trading & Alerts', [
    textPanel('# Paper Trading & Alerts\nAccount activity, orders, worker throughput, queues, and alert processing.', 0),
    row('01 · Trading Snapshot', 3),
    panel('Paper Accounts', 'wows_paper_accounts', 0, 4, 6, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Current paper-trading accounts.' }),
    panel('Open Orders', 'wows_paper_open_orders', 6, 4, 6, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Current open paper orders.' }),
    panel('Active Traders · 24h', 'wows_paper_active_traders{window="24h"}', 12, 4, 6, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Distinct traders active during the last day.' }),
    panel('Active Alerts', 'wows_alerts{status="active"}', 18, 4, 6, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Price alerts currently armed.' }),
    row('02 · Worker Operations', 8),
    panel('Accounts Processed Rate', 'sum by (service) (rate(wows_worker_accounts_processed_total[5m]))', 0, 9, 8, 7, 'timeseries', 'ops', { legendFormat: '{{service}}', description: 'Five-minute account processing rate.' }),
    panel('Queue Depth', 'sum by (service,status) (wows_worker_queue_depth)', 8, 9, 8, 7, 'timeseries', 'short', { legendFormat: '{{service}} · {{status}}', custom: { stacking: { group: 'queue', mode: 'normal' } }, description: 'Ready and claimed work by service.' }),
    panel('Worker Loop Duration', 'max by (service) (wows_worker_loop_last_duration_seconds)', 16, 9, 8, 7, 'timeseries', 's', { legendFormat: '{{service}}', description: 'Duration of the most recent worker loop.' }),
    row('03 · Alert Delivery', 16),
    panel('Worker Health', 'max by (service) (wows_worker_healthy)', 0, 17, 8, 7, 'table', 'short', { thresholds: palette.health, mappings: healthMappings, transformations: tableTransformations('State'), description: 'Latest worker liveness state.' }),
    panel('Alert Sweeps · 24h', 'sum by (outcome) (increase(wows_worker_alert_sweeps_total[24h]))', 8, 17, 8, 7, 'timeseries', 'short', { legendFormat: '{{outcome}}', description: 'Alert scanning outcomes over the selected period.' }),
    panel('Triggered Alerts', 'wows_alerts{status="triggered"}', 16, 17, 8, 7, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Alerts currently recorded as triggered.' }),
  ]],
  ['wows-ai-providers', 'WOWS · AI & Providers', [
    textPanel('# AI & Providers\nModel demand, upstream reliability, evidence freshness, and trustworthy quota visibility.', 0),
    row('01 · Provider Snapshot', 3),
    panel('AI Requests · 24h', 'sum(increase(wows_ai_requests_total[24h]))', 0, 4, 6, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'AI requests during the last 24 hours.' }),
    panel('AI Tokens · 24h', 'sum(increase(wows_ai_tokens_total[24h]))', 6, 4, 6, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Observed input and output tokens.' }),
    panel('Provider Failures · 24h', 'sum(increase(wows_provider_requests_total{outcome=~"failure|timeout|rate_limited"}[24h]))', 12, 4, 6, 4, 'stat', 'short', { thresholds: [{ color: 'green' }, { color: 'red', value: 1 }], colorMode: 'value', decimals: 0, description: 'Upstream failures, timeouts, and rate limits.' }),
    panel('Connected Feeds', 'sum(wows_provider_connection_healthy == 1)', 18, 4, 6, 4, 'stat', 'short', { thresholds: palette.healthyCount, colorMode: 'value', decimals: 0, description: 'Healthy live market-data connections.' }),
    row('02 · Demand & Outcomes', 8),
    panel('AI Requests by Provider', 'sum by (provider,outcome) (increase(wows_ai_requests_total[1h]))', 0, 9, 12, 7, 'timeseries', 'short', { legendFormat: '{{provider}} · {{outcome}}', description: 'Hourly AI request outcomes by normalized provider.' }),
    panel('Provider Request Rate', 'sum by (provider,outcome) (rate(wows_provider_requests_total[5m]))', 12, 9, 12, 7, 'timeseries', 'reqps', { legendFormat: '{{provider}} · {{outcome}}', description: 'Five-minute upstream request rate.' }),
    panel('Token Flow', 'sum by (provider,status) (increase(wows_ai_tokens_total[1h]))', 0, 16, 12, 7, 'timeseries', 'short', { legendFormat: '{{provider}} · {{status}}', custom: { stacking: { group: 'tokens', mode: 'normal' } }, description: 'Hourly input and output token consumption.' }),
    panel('Requests · Current UTC Day', 'sum by (provider) (wows_provider_requests_window{window="utc_day"})', 12, 16, 12, 7, 'bargauge', 'short', { thresholds: palette.info, legendFormat: '{{provider}}', description: 'Durable request accounting for the current UTC day.' }),
    row('03 · Evidence & Quotas', 23),
    panel('Observed Provider Health · 24h', 'max by (service) (wows_service_health{service=~"alpaca|coingecko|resend|gemini|groq"}) > -2', 0, 24, 12, 8, 'state-timeline', 'short', { thresholds: palette.health, mappings: healthMappings, legendFormat: '{{service}}', description: 'Evidence expires to Unavailable when observations become stale. Providers with no request evidence are omitted.' }),
    panel('Last Successful Request Age', 'time() - max by (provider) (wows_provider_last_success_timestamp_seconds)', 12, 24, 6, 8, 'table', 's', { transformations: tableTransformations('Age'), thresholds: palette.providerFreshness, description: 'Age of the most recent successful provider request.' }),
    panel('Quota Confidence', 'max by (provider,quota_confidence) (wows_provider_quota_confidence)', 18, 24, 6, 8, 'table', 'short', { transformations: quotaTransformations(), fieldOverrides: [{ matcher: { id: 'byName', options: 'Confidence' }, properties: [{ id: 'mappings', value: quotaMappings }, { id: 'custom.cellOptions', value: { type: 'color-background', mode: 'basic' } }] }], description: 'Whether quota evidence is reported, estimated, or unavailable.' }),
    panel('Reported Quota Utilization', 'max by (provider,kind) (wows_provider_quota_utilization_ratio)', 0, 32, 12, 7, 'bargauge', 'percentunit', { thresholds: palette.utilization, noValue: 'No reported limit', legendFormat: '{{provider}} · {{kind}}', description: 'Utilization only where a provider supplied used and limit values.' }),
    panel('Provider Error Ratio · 5m', 'wows:provider_error_ratio:5m', 12, 32, 12, 7, 'timeseries', 'percentunit', { legendFormat: '{{provider}}', description: 'Recent failures divided by all provider requests.' }),
  ]],
  ['wows-infrastructure', 'WOWS · Infrastructure & Delivery', [
    textPanel('# Infrastructure & Delivery\nRuntime state, dependency probes, queues, storage, streaming, and recovery readiness.', 0),
    row('01 · Runtime Snapshot', 3),
    panel('Healthy Services', 'count(max by (service) (wows_service_health) == 1)', 0, 4, 4, 4, 'stat', 'short', { thresholds: palette.healthyCount, colorMode: 'value', decimals: 0, description: 'Services with fresh healthy evidence.' }),
    panel('Healthy Workers', 'count(max by (service) (wows_worker_healthy) == 1)', 4, 4, 4, 4, 'stat', 'short', { thresholds: palette.healthyCount, colorMode: 'value', decimals: 0, description: 'Workers reporting healthy.' }),
    panel('MongoDB Storage', 'wows_storage_bytes{service="mongodb"}', 8, 4, 4, 4, 'stat', 'bytes', { thresholds: palette.info, colorMode: 'value', description: 'Observed MongoDB storage consumption.' }),
    panel('Turso Candles Cached', 'wows_turso_cached_candles', 12, 4, 4, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Total historical candle bars cached in Turso SQLite.' }),
    panel('Redis Active Keys', 'wows_redis_keys', 16, 4, 4, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Current active keys in Upstash Redis cache.' }),
    panel('Stream Clients', 'sum(wows_stream_clients)', 20, 4, 4, 4, 'stat', 'short', { thresholds: palette.info, colorMode: 'value', decimals: 0, description: 'Current connected streaming clients.' }),
    row('02 · Dependency Evidence', 8),
    panel('Service Health · 24h', 'max by (service) (wows_service_health)', 0, 9, 12, 8, 'state-timeline', 'short', { thresholds: palette.health, mappings: healthMappings, legendFormat: '{{service}}', description: 'Observed runtime and dependency state history.' }),
    panel('Dependency Probe Duration', 'max by (service) (wows_service_probe_duration_seconds)', 12, 9, 12, 8, 'timeseries', 's', { legendFormat: '{{service}}', description: 'Latency of bounded Next.js, MongoDB, Redis, and Turso checks.' }),
    panel('Dependency Last Check Age', 'time() - max by (service) (wows_service_last_checked_timestamp_seconds)', 0, 17, 12, 7, 'table', 's', { transformations: tableTransformations('Age'), thresholds: palette.collectorFreshness, description: 'Age of the latest active dependency check.' }),
    panel('Worker Health', 'max by (service) (wows_worker_healthy)', 12, 17, 12, 7, 'table', 'short', { thresholds: palette.health, mappings: healthMappings, transformations: tableTransformations('State'), description: 'Current worker health by service.' }),
    row('03 · Capacity & Recovery', 24),
    panel('Queue Pressure', 'sum by (service,status) (wows_worker_queue_depth) or sum by (status) (wows_email_queue_depth)', 0, 25, 8, 7, 'timeseries', 'short', { legendFormat: '{{service}} · {{status}}', description: 'Worker and outbound-email queue depth.' }),
    panel('Stream Capacity', 'max by (status) (wows_stream_capacity_slots)', 8, 25, 8, 7, 'bargauge', 'short', { thresholds: palette.info, legendFormat: '{{status}}', description: 'Used and available streaming capacity slots.' }),
    panel('Collector Freshness', 'time() - wows_observability_scrape_timestamp_seconds', 16, 25, 4, 7, 'stat', 's', { thresholds: palette.collectorFreshness, colorMode: 'value', noValue: 'No telemetry', description: 'Age of the latest authoritative scrape.' }),
    panel('Backup Age', 'time() - wows_backup_last_success_timestamp_seconds', 20, 25, 4, 7, 'stat', 's', { thresholds: palette.freshness, colorMode: 'value', noValue: 'No backup', description: 'Age of the most recent verified backup.' }),
  ]],
  ['wows-capacity-growth', 'WOWS · Capacity & Growth', [
    textPanel('# Capacity & Growth\nResource headroom, trustworthy limits, exhaustion forecasts, and product growth.', 0),
    row('01 · Capacity Posture', 3),
    panel('Capacity Utilization', 'topk(6, wows_capacity_utilization_ratio or wows_provider_quota_utilization_ratio)', 0, 4, 12, 7, 'bargauge', 'percentunit', {
      thresholds: palette.utilization, decimals: 0, noValue: 'No capacity evidence', legendFormat: '{{service}}{{provider}} · {{kind}}', transformations: capacityLegendTransformations(),
      description: 'The highest known infrastructure or provider quota utilizations. The panels below provide the per-resource breakdown.',
    }),
    panel('Projected Days Remaining', 'wows_capacity_projected_days_to_exhaustion', 12, 4, 12, 7, 'table', 'd', { description: 'Evidence-backed projected days to exhaustion.' }),
    panel('Current vs Limit', 'wows_capacity_current or wows_capacity_limit', 0, 11, 12, 7, 'timeseries', 'short', { legendFormat: '{{service}} · {{kind}} · {{__name__}}', description: 'Current consumption compared with configured limits.' }),
    panel('Forecast Confidence', 'wows_capacity_forecast_status', 12, 11, 12, 7, 'table', 'short', { transformations: tableTransformations('Available'), description: 'Forecast availability and confidence state.' }),
    row('02 · Product Growth', 18),
    panel('Users', 'wows_users', 0, 19, 8, 7, 'timeseries', 'short', { legendFormat: 'users', description: 'Authoritative user-count trend.' }),
    panel('Paper Trades', 'wows_paper_trades_total', 8, 19, 8, 7, 'timeseries', 'short', { legendFormat: 'paper trades', description: 'Cumulative paper-trade growth.' }),
    panel('AI Requests · Daily', 'sum(increase(wows_ai_requests_total[1d]))', 16, 19, 8, 7, 'timeseries', 'short', { legendFormat: 'AI requests', description: 'Daily AI request volume.' }),
    row('03 · Grafana Cloud Budget', 26),
    panel('Active Series', 'grafanacloud_instance_active_series', 0, 27, 8, 7, 'timeseries', 'short', { legendFormat: 'active series', description: 'Grafana Cloud active-series usage.' }, usageDatasource),
    panel('Series Allowance Used', 'grafanacloud_instance_active_series / ${GRAFANA_ACTIVE_SERIES_ALLOWANCE}', 8, 27, 8, 7, 'bargauge', 'percentunit', { thresholds: palette.utilization, description: 'Share of the configured active-series allowance.' }, usageDatasource),
    panel('Trace Ingestion', 'grafanacloud_traces_instance_spans_received_total:rate5m', 16, 27, 8, 7, 'timeseries', 'ops', { legendFormat: 'spans / second', description: 'Five-minute trace ingestion rate.' }, usageDatasource),
  ]],
  ['wows-technology-inventory', 'WOWS · Technology Inventory', [
    textPanel('# Technology Inventory\nDeployed components, configuration posture, and observed runtime state.', 0),
    row('01 · Component Catalog', 3),
    panel('All Components', 'wows_component_info', 0, 4, 24, 10, 'table', 'short', { transformations: tableTransformations('Present'), description: 'Current bounded WOWS component inventory.' }),
    row('02 · Configuration & Runtime', 14),
    panel('Configuration Status', 'max by (component) (wows_component_configured)', 0, 15, 12, 9, 'table', 'short', {
      mappings: [{ type: 'value', options: { 0: { text: 'Not configured', color: 'gray' }, 1: { text: 'Configured', color: 'green' } } }],
      transformations: tableTransformations('Status'), description: 'Configuration presence by component.',
    }),
    panel('Runtime Status', 'max by (service) (wows_service_health)', 12, 15, 12, 9, 'table', 'short', {
      thresholds: palette.health, mappings: healthMappings, transformations: tableTransformations('State'),
      description: 'Observed runtime state for components with health evidence.',
    }),
  ]],
];

for (const [uid, title, panels] of definitions) {
  const path = join(output, `${uid}.json`);
  const document = dashboard(uid, title, panels);
  validateDashboard(document);
  writeFileSync(path, `${JSON.stringify(document, null, 2)}\n`);
}
