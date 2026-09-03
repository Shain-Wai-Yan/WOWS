import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const baseUrl = process.env.GRAFANA_URL?.replace(/\/$/, '');
const token = process.env.GRAFANA_SERVICE_ACCOUNT_TOKEN;
if (!baseUrl || !token) throw new Error('GRAFANA_URL and GRAFANA_SERVICE_ACCOUNT_TOKEN are required');

const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
const folderUid = 'wows-founder-control-center';
const prometheusDatasourceUid = process.env.GRAFANA_PROMETHEUS_DATASOURCE_UID || 'grafanacloud-wows-prom';

const recordingRules = [
  {
    uid: 'wows-record-provider-error-ratio',
    title: 'WOWS · Provider error ratio (5m)',
    metric: 'wows:provider_error_ratio:5m',
    expr: 'sum by (provider) (rate(wows_provider_requests_total{outcome=~"failure|timeout|rate_limited"}[5m])) / clamp_min(sum by (provider) (rate(wows_provider_requests_total[5m])), 0.000001)',
  },
  {
    uid: 'wows-record-quota-utilization',
    title: 'WOWS · Trusted quota utilization',
    metric: 'wows:quota_utilization_ratio',
    expr: 'wows_provider_quota_utilization_ratio * on(provider) group_left(quota_confidence) wows_provider_quota_confidence{quota_confidence="reported"}',
  },
  {
    uid: 'wows-record-backup-age',
    title: 'WOWS · Verified backup age',
    metric: 'wows:backup_age_seconds',
    expr: 'time() - wows_backup_last_success_timestamp_seconds',
  },
  {
    uid: 'wows-record-stream-capacity',
    title: 'WOWS · Stream capacity utilization',
    metric: 'wows:stream_capacity_utilization_ratio',
    expr: 'wows_stream_capacity_slots{status="used"} / clamp_min(wows_stream_capacity_slots{status="total"}, 1)',
  },
];

async function request(path, init) {
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers: { ...headers, ...init?.headers } });
  if (!response.ok && response.status !== 412) {
    throw new Error(`Grafana request ${path} failed with HTTP ${response.status}`);
  }
  return response;
}

await request('/api/folders', {
  method: 'POST',
  body: JSON.stringify({ uid: folderUid, title: 'WOWS Founder Control Center' }),
});

const directory = fileURLToPath(new URL('../observability/grafana/dashboards/', import.meta.url));
for (const file of (await readdir(directory)).filter((name) => name.endsWith('.json')).sort()) {
  const dashboard = JSON.parse(await readFile(join(directory, file), 'utf8'));
  await request('/api/dashboards/db', {
    method: 'POST',
    body: JSON.stringify({ dashboard, folderUid, overwrite: true, message: 'Provisioned from the WOWS repository' }),
  });
  console.log(`[grafana] provisioned ${dashboard.title}`);
}

try {
  const existingRulesResponse = await request('/api/v1/provisioning/alert-rules', { method: 'GET' });
  const existingRules = await existingRulesResponse.json();
  const existingRuleUids = new Set(existingRules.map((rule) => rule.uid));

  for (const rule of recordingRules) {
    const body = {
      title: rule.title,
      ruleGroup: 'WOWS Recording Rules',
      folderUID: folderUid,
      for: '0s',
      uid: rule.uid,
      labels: { system: 'wows', managed_by: 'repository' },
      data: [{
        refId: 'A',
        queryType: '',
        relativeTimeRange: { from: 600, to: 0 },
        datasourceUid: prometheusDatasourceUid,
        model: { expr: rule.expr, intervalMs: 60_000, maxDataPoints: 43_200, refId: 'A' },
      }],
      record: { metric: rule.metric, from: 'A', target_datasource_uid: prometheusDatasourceUid },
    };
    const path = existingRuleUids.has(rule.uid)
      ? `/api/v1/provisioning/alert-rules/${rule.uid}`
      : '/api/v1/provisioning/alert-rules';
    await request(path, { method: existingRuleUids.has(rule.uid) ? 'PUT' : 'POST', body: JSON.stringify(body) });
    console.log(`[grafana] provisioned recording rule ${rule.metric}`);
  }
} catch (error) {
  console.warn(`[grafana] alert-rules provisioning skipped: ${error.message} (Grant Alerting Admin permissions to your Service Account token if recording rules are desired)`);
}
