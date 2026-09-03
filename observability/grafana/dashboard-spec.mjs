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
  neutral: [{ color: 'blue' }],
  healthyCount: [{ color: 'red' }, { color: 'green', value: 1 }],
  health: [{ color: 'dark-red' }, { color: 'red', value: 0 }, { color: 'green', value: 1 }],
  utilization: [{ color: 'green' }, { color: 'orange', value: 0.7 }, { color: 'red', value: 0.9 }],
  freshness: [{ color: 'green' }, { color: 'orange', value: 86400 }, { color: 'red', value: 129600 }],
  collectorFreshness: [{ color: 'green' }, { color: 'orange', value: 300 }, { color: 'red', value: 900 }],
};

const healthMappings = [{
  type: 'value',
  options: {
    '-2': { text: 'Not configured', color: 'gray' },
    '-1': { text: 'Unavailable', color: 'gray' },
    0: { text: 'Down', color: 'red' },
    1: { text: 'Healthy', color: 'green' },
  },
}];

const backupMappings = [{
  type: 'value',
  options: {
    '-1': { text: 'In progress / unavailable', color: 'orange' },
    0: { text: 'Failed', color: 'red' },
    1: { text: 'Completed', color: 'green' },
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

function panel(title, expr, x, y, w = 6, h = 5, type = 'stat', unit = 'short', config = {}, source = datasource) {
  panelId += 1;
  const {
    description,
    thresholds = type === 'bargauge' ? palette.utilization : palette.neutral,
    mappings = [],
    noValue = type === 'stat' ? '0' : undefined,
    transformations = type === 'table' ? tableTransformations() : [],
    legendFormat = '{{service}}{{provider}}{{status}}{{feature}}{{outcome}}',
    colorMode = type === 'stat' ? 'background' : undefined,
    graphMode = type === 'stat' ? 'area' : undefined,
    ...panelOptions
  } = config;
  const isTimeSeries = type === 'timeseries';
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
    }],
    fieldConfig: {
      defaults: {
        unit,
        noValue,
        color: { mode: isTimeSeries ? 'palette-classic' : 'thresholds' },
        thresholds: { mode: 'absolute', steps: thresholds },
        mappings,
      },
      overrides: [],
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
      ...panelOptions,
    },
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
    tags: ['wows', 'founder-control-center'],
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

const definitions = [
  ['wows-control-center', 'WOWS Control Center', [
    panel('Services Healthy', 'count(max by (service) (wows_service_health) == 1)', 0, 0, 4, 4, 'stat', 'short', {
      thresholds: palette.healthyCount,
      description: 'Runtime and external services currently reporting a healthy state.',
    }),
    panel('Users', 'wows_users', 4, 0, 4, 4, 'stat', 'short', { description: 'Authoritative user count from Better Auth records in MongoDB.' }),
    panel('Signed-in Activity · 24h', 'wows_sessions_active{window="24h"}', 8, 0, 4, 4, 'stat', 'short', { description: 'Authenticated sessions created or refreshed during the last 24 hours.' }),
    panel('Meaningful Users · 24h', 'wows_product_active_users{window="24h"}', 12, 0, 4, 4, 'stat', 'short', { description: 'Privacy-safe distinct actors who used a meaningful WOWS feature. Zero is not an outage.' }),
    panel('Paper Trades', 'wows_paper_trades_total', 16, 0, 4, 4, 'stat', 'short', { description: 'Authoritative cumulative paper-trade count.' }),
    panel('Active Alerts', 'wows_alerts{status="active"}', 20, 0, 4, 4, 'stat', 'short', { description: 'User-created price alerts currently active. Zero is a valid state.' }),
    panel('Service Catalog', 'max by (service) (wows_service_health)', 0, 4, 12, 8, 'table', 'short', {
      thresholds: palette.health,
      mappings: healthMappings,
      transformations: tableTransformations('State'),
      description: 'Truthful service states: Healthy, Down, Unavailable, or Not configured.',
    }),
    panel('Provider Quota Confidence', 'max by (provider, quota_confidence) (wows_provider_quota_confidence)', 12, 4, 12, 8, 'table', 'short', {
      transformations: quotaTransformations(),
      description: 'Reported is authoritative, estimated is calculated from WOWS accounting, and unavailable means no reliable provider value exists.',
    }),
    panel('AI Requests', 'sum(increase(wows_ai_requests_total[24h])) by (provider,outcome)', 0, 12, 8, 6, 'timeseries'),
    panel('Worker Queue', 'sum(wows_worker_queue_depth) by (service,status)', 8, 12, 8, 6, 'timeseries'),
    panel('Backup Age', 'time() - wows_backup_last_success_timestamp_seconds', 16, 12, 8, 6, 'stat', 's', {
      thresholds: palette.freshness,
      noValue: 'No verified backup',
      description: 'Time since the most recent successfully completed backup.',
    }),
    panel('What Will Break First?', 'wows_capacity_projected_days_to_exhaustion', 0, 18, 12, 8, 'table', 'd'),
    panel('Capacity Utilization', 'wows_capacity_utilization_ratio', 12, 18, 12, 8, 'bargauge', 'percentunit', { thresholds: palette.utilization }),
    panel('Grafana Active Series', 'grafanacloud_instance_active_series', 0, 26, 12, 5, 'stat', 'short', {}, usageDatasource),
    panel('Grafana Series Allowance Used', 'grafanacloud_instance_active_series / ${GRAFANA_ACTIVE_SERIES_ALLOWANCE}', 12, 26, 12, 5, 'bargauge', 'percentunit', {}, usageDatasource),
  ]],
  ['wows-users-engagement', 'WOWS · Users & Engagement', [
    panel('Users', 'wows_users', 0, 0, 6, 4),
    panel('Verified Registrations', 'wows_registrations_total', 6, 0, 6, 4),
    panel('Account Deletions', 'wows_account_deletions_total', 12, 0, 6, 4),
    panel('Signed-in Activity', 'wows_sessions_active{window="24h"}', 18, 0, 6, 4),
    panel('Meaningful Active Users', 'wows_product_active_users{window="24h"}', 0, 4, 8, 6, 'timeseries'),
    panel('Feature Adoption · 24h', 'wows_feature_active_users{window="24h"}', 8, 4, 16, 6, 'bargauge'),
  ]],
  ['wows-trading-alerts', 'WOWS · Paper Trading & Alerts', [
    panel('Paper Accounts', 'wows_paper_accounts', 0, 0, 6, 4),
    panel('Open Orders', 'wows_paper_open_orders', 6, 0, 6, 4),
    panel('Active Traders · 24h', 'wows_paper_active_traders{window="24h"}', 12, 0, 6, 4),
    panel('Active Alerts', 'wows_alerts{status="active"}', 18, 0, 6, 4),
    panel('Worker Processing', 'sum(rate(wows_worker_accounts_processed_total[5m])) by (service)', 0, 4, 12, 6, 'timeseries', 'ops'),
    panel('Worker Queue', 'sum(wows_worker_queue_depth) by (status)', 12, 4, 12, 6, 'timeseries'),
    panel('Worker Health', 'max by (service) (wows_worker_healthy)', 0, 10, 12, 5, 'table', 'short', {
      thresholds: palette.health,
      mappings: healthMappings,
      transformations: tableTransformations('State'),
    }),
    panel('Alert Sweeps', 'sum(increase(wows_worker_alert_sweeps_total[24h])) by (outcome)', 12, 10, 12, 5, 'timeseries'),
  ]],
  ['wows-ai-providers', 'WOWS · AI & Providers', [
    panel('AI Requests · 24h', 'sum(increase(wows_ai_requests_total[24h]))', 0, 0, 6, 4),
    panel('AI Tokens · 24h', 'sum(increase(wows_ai_tokens_total[24h]))', 6, 0, 6, 4),
    panel('Provider Failures · 24h', 'sum(increase(wows_provider_requests_total{outcome=~"failure|timeout|rate_limited"}[24h]))', 12, 0, 6, 4),
    panel('Connected Feeds', 'sum(wows_provider_connection_healthy == 1)', 18, 0, 6, 4, 'stat', 'short', { thresholds: palette.healthyCount }),
    panel('AI by Provider & Outcome', 'sum(increase(wows_ai_requests_total[24h])) by (provider,outcome,model_family)', 0, 4, 12, 7, 'timeseries'),
    panel('Provider Requests', 'sum(rate(wows_provider_requests_total[5m])) by (provider,outcome)', 12, 4, 12, 7, 'timeseries', 'reqps'),
    panel('Quota Confidence', 'max by (provider, quota_confidence) (wows_provider_quota_confidence)', 0, 11, 24, 7, 'table', 'short', {
      transformations: quotaTransformations(),
    }),
  ]],
  ['wows-infrastructure', 'WOWS · Infrastructure & Delivery', [
    panel('Service Health', 'max by (service) (wows_service_health)', 0, 0, 12, 8, 'table', 'short', {
      thresholds: palette.health,
      mappings: healthMappings,
      transformations: tableTransformations('State'),
    }),
    panel('Worker Health', 'max by (service) (wows_worker_healthy)', 12, 0, 12, 8, 'table', 'short', {
      thresholds: palette.health,
      mappings: healthMappings,
      transformations: tableTransformations('State'),
    }),
    panel('MongoDB Storage', 'wows_storage_bytes{service="mongodb"}', 0, 8, 8, 5, 'stat', 'bytes'),
    panel('Email Queue', 'wows_email_queue_depth', 8, 8, 8, 5, 'timeseries'),
    panel('Stream Capacity', 'wows_stream_capacity_slots', 16, 8, 8, 5, 'bargauge'),
    panel('Collector Freshness', 'time() - wows_observability_scrape_timestamp_seconds', 0, 13, 8, 5, 'stat', 's', {
      thresholds: palette.collectorFreshness,
      noValue: 'No telemetry',
    }),
    panel('Backup Freshness', 'time() - wows_backup_last_success_timestamp_seconds', 8, 13, 8, 5, 'stat', 's', {
      thresholds: palette.freshness,
      noValue: 'No verified backup',
    }),
    panel('Latest Backup State', 'wows_backup_last_run_status', 16, 13, 8, 5, 'stat', 'short', {
      thresholds: palette.health,
      mappings: backupMappings,
      noValue: 'Unavailable',
    }),
  ]],
  ['wows-capacity-growth', 'WOWS · Capacity & Growth', [
    panel('Capacity Utilization', 'wows_capacity_utilization_ratio', 0, 0, 12, 7, 'bargauge', 'percentunit'),
    panel('Projected Days Remaining', 'wows_capacity_projected_days_to_exhaustion', 12, 0, 12, 7, 'table', 'd'),
    panel('Current vs Limit', 'wows_capacity_current or wows_capacity_limit', 0, 7, 12, 7, 'timeseries'),
    panel('Forecast Confidence', 'wows_capacity_forecast_status', 12, 7, 12, 7, 'table'),
    panel('User Growth · 14d', 'wows_users', 0, 14, 8, 6, 'timeseries'),
    panel('Trading Growth · 14d', 'wows_paper_trades_total', 8, 14, 8, 6, 'timeseries'),
    panel('AI Growth · 14d', 'sum(increase(wows_ai_requests_total[1d]))', 16, 14, 8, 6, 'timeseries'),
    panel('Grafana Active Series', 'grafanacloud_instance_active_series', 0, 20, 8, 6, 'timeseries', 'short', {}, usageDatasource),
    panel('Grafana Series Allowance Used', 'grafanacloud_instance_active_series / ${GRAFANA_ACTIVE_SERIES_ALLOWANCE}', 8, 20, 8, 6, 'bargauge', 'percentunit', {}, usageDatasource),
    panel('Grafana Trace Ingestion', 'grafanacloud_traces_instance_spans_received_total:rate5m', 16, 20, 8, 6, 'timeseries', 'ops', {}, usageDatasource),
  ]],
  ['wows-technology-inventory', 'WOWS · Technology Inventory', [
    panel('All Components', 'wows_component_info', 0, 0, 24, 12, 'table'),
    panel('Configuration Status', 'max by (component) (wows_component_configured)', 0, 12, 12, 8, 'table', 'short', {
      mappings: [{ type: 'value', options: { 0: { text: 'Not configured', color: 'gray' }, 1: { text: 'Configured', color: 'green' } } }],
      transformations: tableTransformations('Status'),
    }),
    panel('Runtime Status', 'max by (service) (wows_service_health)', 12, 12, 12, 8, 'table', 'short', {
      thresholds: palette.health,
      mappings: healthMappings,
      transformations: tableTransformations('State'),
    }),
  ]],
];

for (const [uid, title, panels] of definitions) {
  panelId = 0;
  writeFileSync(join(output, `${uid}.json`), `${JSON.stringify(dashboard(uid, title, panels), null, 2)}\n`);
}
