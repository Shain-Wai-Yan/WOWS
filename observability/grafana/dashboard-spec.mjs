import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const output = join(here, 'dashboards');
mkdirSync(output, { recursive: true });

const datasource = { type: 'prometheus', uid: '${DS_PROMETHEUS}' };
const usageDatasource = { type: 'prometheus', uid: '${DS_GRAFANA_USAGE}' };
let panelId = 0;

const palette = {
  brand: [{ color: 'yellow' }],
  neutral: [{ color: 'yellow' }],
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
    }],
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

    row('02 · Runtime & Provider Evidence', 8),
    panel('Service Health · 24h', 'max by (service) (wows_service_health)', 0, 9, 16, 8, 'state-timeline', 'short', {
      thresholds: palette.health, mappings: healthMappings, legendFormat: '{{service}}',
      description: 'A 24-hour state matrix. Each row shows when a service was Healthy, Down, Unavailable, or Not configured.',
    }),
    panel('Provider Quota Confidence', 'max by (provider, quota_confidence) (wows_provider_quota_confidence)', 16, 9, 8, 8, 'table', 'short', {
      transformations: quotaTransformations(),
      fieldOverrides: [{
        matcher: { id: 'byName', options: 'Confidence' },
        properties: [
          { id: 'mappings', value: quotaMappings },
          { id: 'custom.align', value: 'center' },
          { id: 'custom.cellOptions', value: { type: 'color-background', mode: 'basic' } },
        ],
      }],
      description: 'Reported is authoritative, estimated is calculated from WOWS accounting, and unavailable means no reliable provider value exists.',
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
    panel('Provider Health Evidence · 24h', 'max by (service) (wows_service_health{service=~"alpaca|coingecko|resend|gemini|groq"})', 0, 25, 12, 7, 'state-timeline', 'short', {
      thresholds: palette.health, mappings: healthMappings, legendFormat: '{{service}}',
      description: 'Evidence-derived provider state. Old evidence becomes Unavailable instead of remaining falsely green.',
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
    panel('Capacity Utilization', 'wows_capacity_utilization_ratio or wows_provider_quota_utilization_ratio', 12, 33, 12, 7, 'bargauge', 'percentunit', {
      thresholds: palette.utilization,
      description: 'Infrastructure and trustworthy provider-reported utilization. Empty means no reliable limit is available.',
    }),

    row('06 · Telemetry Budget', 40),
    panel('Grafana Active Series', 'grafanacloud_instance_active_series', 0, 41, 12, 5, 'stat', 'short', {
      thresholds: palette.info, colorMode: 'value', decimals: 0,
      description: 'Current active metric series billed by Grafana Cloud.',
    }, usageDatasource),
    panel('Series Allowance Used', 'grafanacloud_instance_active_series / ${GRAFANA_ACTIVE_SERIES_ALLOWANCE}', 12, 41, 12, 5, 'bargauge', 'percentunit', {
      thresholds: palette.utilization, description: 'Active series divided by the configured allowance.',
    }, usageDatasource),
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
    panel('Observed Provider Health · 24h', 'max by (service) (wows_service_health{service=~"alpaca|coingecko|resend|gemini|groq"})', 0, 18, 12, 7, 'state-timeline', 'short', {
      thresholds: palette.health,
      mappings: healthMappings,
      legendFormat: '{{service}}',
      description: 'Recent request evidence. Healthy and Down expire to Unavailable after the evidence freshness window.',
    }),
    panel('Last Successful Request Age', 'time() - max by (provider) (wows_provider_last_success_timestamp_seconds)', 12, 18, 12, 7, 'table', 's', {
      transformations: tableTransformations('Age'),
      thresholds: palette.providerFreshness,
    }),
    panel('Requests · Current UTC Day', 'sum by (provider) (wows_provider_requests_window{window="utc_day"})', 0, 25, 12, 7, 'bargauge', 'short', {
      thresholds: palette.neutral,
      description: 'Request estimates reconstructed from durable daily rollups.',
    }),
    panel('Reported Quota Utilization', 'max by (provider,kind) (wows_provider_quota_utilization_ratio)', 12, 25, 12, 7, 'bargauge', 'percentunit', {
      thresholds: palette.utilization,
      noValue: 'No reported limit',
      legendFormat: '{{provider}} · {{kind}}',
      description: 'Only appears when an authoritative provider response supplied both used and limit values.',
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
    panel('Dependency Probe Duration', 'max by (service) (wows_service_probe_duration_seconds)', 0, 18, 12, 7, 'timeseries', 's', {
      legendFormat: '{{service}}',
      description: 'Latency of the bounded Next.js, MongoDB, Redis, and Turso checks. Every probe has an independent five-second deadline.',
    }),
    panel('Dependency Last Check Age', 'time() - max by (service) (wows_service_last_checked_timestamp_seconds)', 12, 18, 12, 7, 'table', 's', {
      transformations: tableTransformations('Age'),
      thresholds: palette.collectorFreshness,
      description: 'Age of the latest active dependency check. Missing rows mean the dependency is not configured.',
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

const phase2Sections = {
  'wows-control-center': {
    rowTitle: '06 · Engine Evidence',
    titles: ['Provider Health Evidence · 24h', 'Provider Last Success Age', 'Provider Requests · UTC Day'],
    layout: [
      { x: 0, w: 12, h: 7 },
      { x: 12, w: 6, h: 7 },
      { x: 18, w: 6, h: 7 },
    ],
    expressions: {
      'Capacity Utilization': 'wows_capacity_utilization_ratio or wows_provider_quota_utilization_ratio',
    },
  },
  'wows-ai-providers': {
    rowTitle: 'Provider Evidence',
    titles: ['Observed Provider Health · 24h', 'Last Successful Request Age', 'Requests · Current UTC Day', 'Reported Quota Utilization'],
    layout: [
      { x: 0, w: 12, h: 7 },
      { x: 12, w: 12, h: 7 },
      { x: 0, w: 12, h: 7, nextRow: true },
      { x: 12, w: 12, h: 7 },
    ],
  },
  'wows-infrastructure': {
    rowTitle: 'Probe Evidence',
    titles: ['Dependency Probe Duration', 'Dependency Last Check Age'],
    layout: [
      { x: 0, w: 12, h: 7 },
      { x: 12, w: 12, h: 7 },
    ],
  },
};

function mergePhase2Panels(existing, generatedPanels, section) {
  const replaceTitles = new Set([section.rowTitle, ...section.titles]);
  existing.panels = existing.panels.filter((item) => !replaceTitles.has(item.title));

  for (const [title, expr] of Object.entries(section.expressions ?? {})) {
    const current = existing.panels.find((item) => item.title === title);
    if (current?.targets?.[0]) current.targets[0].expr = expr;
  }

  let nextId = Math.max(0, ...existing.panels.map((item) => item.id ?? 0)) + 1;
  const bottom = Math.max(0, ...existing.panels.map((item) => (item.gridPos?.y ?? 0) + (item.gridPos?.h ?? 0)));
  const existingRow = [...existing.panels].reverse().find((item) => item.type === 'row');
  const sectionRow = existingRow
    ? structuredClone(existingRow)
    : row(section.rowTitle, bottom);
  sectionRow.id = nextId++;
  sectionRow.title = section.rowTitle;
  sectionRow.gridPos = { x: 0, y: bottom, w: 24, h: 1 };
  sectionRow.collapsed = false;
  sectionRow.panels = [];
  existing.panels.push(sectionRow);

  let y = bottom + 1;
  section.titles.forEach((title, index) => {
    const source = generatedPanels.find((item) => item.title === title);
    if (!source) throw new Error(`Missing generated Phase 2 panel: ${title}`);
    const position = section.layout[index];
    if (position.nextRow) y += section.layout[index - 1].h;
    const item = structuredClone(source);
    item.id = nextId++;
    item.gridPos = { x: position.x, y, w: position.w, h: position.h };
    existing.panels.push(item);
  });

  return existing;
}

for (const [uid, title, panels] of definitions) {
  const path = join(output, `${uid}.json`);
  if (uid === 'wows-control-center') {
    writeFileSync(path, `${JSON.stringify(dashboard(uid, title, panels), null, 2)}\n`);
    continue;
  }
  if (!existsSync(path)) {
    panelId = 0;
    writeFileSync(path, `${JSON.stringify(dashboard(uid, title, panels), null, 2)}\n`);
    continue;
  }

  const section = phase2Sections[uid];
  if (!section) continue;
  const existing = JSON.parse(readFileSync(path, 'utf8'));
  const merged = mergePhase2Panels(existing, panels, section);
  writeFileSync(path, `${JSON.stringify(merged, null, 2)}\n`);
}
