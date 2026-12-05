import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { REQUIRED_USAGE, evaluateCostGate, newsForecast } from './cost-budget.mjs';

const exec = promisify(execFile);
const project = 'wows-512514';
const costAnnotations = (annotations = {}) => Object.fromEntries(Object.entries(annotations).filter(([key]) => [
  'autoscaling.knative.dev/minScale', 'autoscaling.knative.dev/maxScale',
  'run.googleapis.com/minScale', 'run.googleapis.com/maxScale',
  'run.googleapis.com/cpu-throttling', 'run.googleapis.com/startup-cpu-boost',
].includes(key)));

async function gcloud(args) {
  try {
    const { stdout } = await exec('gcloud', [...args, ...(args.some((arg) => arg.startsWith('--format=')) ? [] : ['--format=json']), '--quiet'], {
      timeout: 60_000, maxBuffer: 8 * 1024 * 1024,
      env: { ...process.env, CLOUDSDK_CORE_DISABLE_PROMPTS: '1' },
    });
    return { available: true, data: JSON.parse(stdout || 'null') };
  } catch {
    // Do not persist raw CLI errors: they may contain account/configuration data.
    return { available: false, reason: 'Read failed or access/API unavailable; no API was enabled' };
  }
}

async function monitoring(projectId, token, start, end) {
  const metrics = {};
  for (const type of ['container/billable_instance_time', 'request_count', 'container/network/sent_bytes_count']) {
    const params = new URLSearchParams({
      filter: `metric.type="run.googleapis.com/${type}" AND resource.type="cloud_run_revision"`,
      'interval.startTime': start, 'interval.endTime': end,
      'aggregation.alignmentPeriod': '86400s',
      'aggregation.perSeriesAligner': 'ALIGN_SUM',
      'aggregation.crossSeriesReducer': 'REDUCE_SUM',
    });
    let total = 0, points = 0, next;
    try {
      do {
        if (next) params.set('pageToken', next);
        const response = await fetch(`https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries?${params}`, {
          headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000),
        });
        if (!response.ok) throw new Error('Monitoring unavailable');
        const body = await response.json();
        for (const series of body.timeSeries ?? []) {
          for (const point of series.points ?? []) {
            total += Number(point.value.doubleValue ?? point.value.int64Value ?? 0);
            points++;
          }
        }
        next = body.nextPageToken;
      } while (next);
      metrics[type] = { available: points > 0, total, points, source: 'Cloud Monitoring; not an invoice or CPU/memory allocation measurement' };
    } catch { metrics[type] = { available: false }; }
  }
  return metrics;
}

const VERCEL_WINDOW_MS = 15 * 60_000;
const VERCEL_INGESTION_LAG_MS = 2 * 60_000;
class VercelTargetError extends Error {}

export async function resolveVercelTarget(
  env = process.env,
  link = new URL('../.vercel/project.json', import.meta.url),
) {
  let projectId = env.VERCEL_PROJECT_ID?.trim();
  let orgId = env.VERCEL_ORG_ID?.trim();
  if (projectId || orgId) {
    if (!projectId || !orgId) throw new VercelTargetError('Set both VERCEL_PROJECT_ID and VERCEL_ORG_ID.');
  } else {
    try {
      ({ projectId, orgId } = JSON.parse(await readFile(link, 'utf8')));
    } catch {
      throw new VercelTargetError('Cannot read .vercel/project.json. Link the project or set VERCEL_PROJECT_ID and VERCEL_ORG_ID.');
    }
  }
  if (typeof projectId !== 'string' || !/^prj_[A-Za-z0-9]+$/.test(projectId) ||
      typeof orgId !== 'string' || !/^(?:team|user)_[A-Za-z0-9]+$/.test(orgId)) {
    throw new VercelTargetError('Expected a Vercel project ID and a team or user ID.');
  }
  return { projectId, orgId };
}

function coversWindow(range, start, end) {
  return Date.parse(range?.start) === Date.parse(start) && Date.parse(range?.end) === Date.parse(end);
}

async function collectVercelWindow(target, start, end, { includeInvocations = false } = {}) {
  const binary = process.env.VERCEL_CLI || 'vercel';
  const window = ['--since', start, '--until', end];
  const result = { verified: false, target, window: { start, end }, note: 'Project runtime sample. Use team Usage for billing totals and Build CPU.' };
  const metrics = [
    ['cpu', ['metrics', 'vercel.function_invocation.function_cpu_time_ms', '--aggregation', 'sum', '--json']],
    ['cpuByRoute', ['metrics', 'vercel.function_invocation.function_cpu_time_ms', '--aggregation', 'sum', '--group-by', 'route', '--order-by', 'value', '--limit', '25', '--json']],
    ['requests', ['logs', 'requests', '--limit', '10000', '--json']],
  ];
  if (includeInvocations) {
    metrics.push(['invocations', ['metrics', 'vercel.function_invocation.count', '--aggregation', 'count', '--json']]);
  }
  await Promise.all(metrics.map(async ([name, args]) => {
    try {
      const { stdout } = await exec(binary, [...args, ...window, '--environment', 'production', '--project', target.projectId, '--scope', target.orgId], { timeout: 60_000, maxBuffer: 32 * 1024 * 1024 });
      if (name !== 'requests') {
        const data = JSON.parse(stdout);
        if (data.error || !Array.isArray(data.summary)) throw new Error('Incomplete metric response');
        result[name] = { available: true, data, completeWindow: coversWindow(data.meta?.effectiveTimeRange, start, end) };
      }
      else {
        const rows = stdout.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
        const summary = rows.find((r) => r.type === 'summary');
        const routes = new Map();
        const deploymentIds = new Set();
        for (const row of rows.filter((r) => r.type === 'request')) {
          const data = row.data;
          if (data.deploymentId) deploymentIds.add(data.deploymentId);
          const route = data.route || '(unmatched)';
          const count = routes.get(route) || { requests: 0, errors: 0, hits: 0, stale: 0, misses: 0 };
          count.requests++;
          if (data.httpStatus >= 500) count.errors++;
          if (data.cacheResult === 'HIT') count.hits++;
          if (data.cacheResult === 'STALE') count.stale++;
          if (data.cacheResult === 'MISS') count.misses++;
          routes.set(route, count);
        }
        result.requests = { available: Boolean(summary), summary, routes: Object.fromEntries(routes),
          deploymentIds: [...deploymentIds].sort(),
          completeWindow: coversWindow(summary?.timeRange, start, end) &&
            summary?.pagination?.hasMore === false && summary?.excludedIntervals?.length === 0 };
      }
    } catch { result[name] = { available: false, reason: 'CLI unavailable, request failed, or plan entitlement missing' }; }
  }));
  return result;
}

async function vercelBaseline() {
  const target = await resolveVercelTarget().catch(() => null);
  if (!target) return { available: false, reason: 'Vercel project link or explicit IDs are missing or invalid' };
  const now = Date.now();
  return collectVercelWindow(
    target,
    new Date(now - 27 * 60_000).toISOString(),
    new Date(now - VERCEL_INGESTION_LAG_MS).toISOString(),
  );
}

async function captureVercel(directory, windows) {
  const target = await resolveVercelTarget();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const firstEnd = Math.floor((Date.now() - VERCEL_INGESTION_LAG_MS) / VERCEL_WINDOW_MS) * VERCEL_WINDOW_MS;
  for (let index = 0; index < windows; index++) {
    const endMs = firstEnd + index * VERCEL_WINDOW_MS;
    const startMs = endMs - VERCEL_WINDOW_MS;
    const delay = endMs + VERCEL_INGESTION_LAG_MS - Date.now();
    if (delay > 0) await wait(delay);
    const start = new Date(startMs).toISOString();
    const end = new Date(endMs).toISOString();
    const report = Date.now() - startMs >= 30 * 60_000
      ? { target, window: { start, end }, available: false, reason: 'Window expired before collection' }
      : await collectVercelWindow(target, start, end, { includeInvocations: true });
    const completeWindow = Boolean(report.cpu?.completeWindow && report.cpuByRoute?.completeWindow &&
      report.invocations?.completeWindow && report.requests?.completeWindow);
    const path = join(directory, `${start.replaceAll(':', '-')}.json`);
    try {
      await writeFile(path, JSON.stringify({ ...report, completeWindow }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      console.log(`${start} to ${end} ${completeWindow ? 'captured' : 'incomplete'}`);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      console.log(`${start} to ${end} already recorded`);
    }
  }
}

export async function collectBaseline() {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const report = {
    schemaVersion: 1, collectedAt: now.toISOString(), project,
    period: { start: start.toISOString(), end: now.toISOString() },
    forecast: newsForecast(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate()),
    note: 'Inventory only. Missing evidence never establishes free-tier headroom.',
  };
  report.billing = await gcloud(['billing', 'projects', 'describe', project]);
  const account = report.billing.data?.billingAccountName?.split('/').at(-1);
  report.projects = account
    ? await gcloud(['billing', 'projects', 'list', `--billing-account=${account}`])
    : { available: false };
  report.budgets = account ? await gcloud(['billing', 'budgets', 'list', `--billing-account=${account}`]) : { available: false };
  const ids = report.projects.available
    ? (report.projects.data ?? []).filter((p) => p.billingEnabled).map((p) => p.projectId)
    : [project];
  if (!ids.includes(project)) ids.push(project);
  let token;
  try { token = (await exec('gcloud', ['auth', 'print-access-token'], { timeout: 30_000 })).stdout.trim(); } catch { /* Missing monitoring evidence. */ }
  report.inventory = [];
  for (const id of ids) {
    const [services, repositories, secrets, builds, buckets] = await Promise.all([
      gcloud(['run', 'services', 'list', `--project=${id}`, '--format=json(metadata.name,metadata.labels,status.url)']),
      gcloud(['artifacts', 'repositories', 'list', `--project=${id}`]),
      gcloud(['secrets', 'list', `--project=${id}`, '--format=json(name,replication)']),
      gcloud(['builds', 'list', `--project=${id}`, '--region=global', `--filter=createTime>=${start.toISOString()}`]),
      gcloud(['storage', 'buckets', 'list', `--project=${id}`]),
    ]);
    // Restrict persisted fields; never collect environment values, build substitutions, or secret contents.
    const item = { project: id, services: [], repositories: repositories.available ? repositories.data.map((r) => ({ name: r.name, sizeBytes: r.sizeBytes, cleanupPolicies: r.cleanupPolicies })) : repositories,
      secrets: [], builds: builds.available ? builds.data.map((b) => ({ id: b.id, createTime: b.createTime, startTime: b.startTime, finishTime: b.finishTime, status: b.status, machineType: b.options?.machineType })) : builds,
      buckets: buckets.available ? buckets.data.map((b) => ({ name: b.name, location: b.location, storageClass: b.storage_class ?? b.storageClass })) : buckets };
    if (services.available) for (const service of services.data ?? []) {
      const region = service.metadata?.labels?.['cloud.googleapis.com/location'];
      if (!region) { item.services.push({ name: service.metadata?.name, configurationAvailable: false }); continue; }
      const detail = await gcloud(['run', 'services', 'describe', service.metadata.name, `--project=${id}`, `--region=${region}`]);
      const template = detail.data?.spec?.template;
      item.services.push({ name: service.metadata.name, region, configurationAvailable: detail.available,
        serviceAnnotations: costAnnotations(detail.data?.metadata?.annotations),
        revisionAnnotations: costAnnotations(template?.metadata?.annotations),
        concurrency: template?.spec?.containerConcurrency, timeoutSeconds: template?.spec?.timeoutSeconds,
        resources: template?.spec?.containers?.map((c) => c.resources),
      });
    } else item.services = services;
    if (secrets.available) {
      const all = secrets.data ?? [];
      for (let offset = 0; offset < all.length; offset += 4) {
        item.secrets.push(...await Promise.all(all.slice(offset, offset + 4).map(async (secret) => {
          const versions = await gcloud(['secrets', 'versions', 'list', secret.name.split('/').at(-1), `--project=${id}`]);
          return { name: secret.name, replication: secret.replication,
            versions: versions.available ? versions.data.map((v) => ({ name: v.name, state: v.state, createTime: v.createTime })) : versions };
        })));
      }
    } else item.secrets = secrets;
    item.monitoring = token ? await monitoring(id, token, start.toISOString(), now.toISOString()) : { available: false };
    report.inventory.push(item);
  }
  report.gate = evaluateCostGate(null, now);
  report.vercel = await vercelBaseline();
  return report;
}

async function main() {
  const [mode, path] = process.argv.slice(2);
  if (!path || !['collect', 'template', 'check', 'capture-vercel', 'watch-vercel'].includes(mode)) {
    throw new Error('Usage: node scripts/cost-baseline.mjs collect <report.json> | template <evidence.json> | check <evidence.json> | capture-vercel <directory> | watch-vercel <directory>');
  }
  if (mode === 'capture-vercel' || mode === 'watch-vercel') {
    await captureVercel(path, mode === 'watch-vercel' ? 3 * 24 * 4 : 1);
    return;
  }
  if (mode === 'template') {
    const template = {
      schemaVersion: 1,
      billing: { account: '', source: '', measuredAt: '', allProjectsVerified: false, freeTierOnly: false, netCost: null, unexplainedCharges: null },
      inngestAccountingVerified: false,
      vercelBaseline: { verified: false, source: '', measuredAt: '', activeCpuMs: null, invocations: null, durationMs: null, periodStart: '', periodEnd: '' },
      usage: REQUIRED_USAGE.map((name) => ({ name, scope: '', scopeComplete: false, unit: '', allowance: null,
        consumed: null, baselineForecast: null, proposedIncrement: null, source: '', measuredAt: '', periodStart: '', periodEnd: '' })),
    };
    await writeFile(path, JSON.stringify(template, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log(`Wrote incomplete evidence template to ${path}; replace nulls with measured values, not assumptions.`);
  } else if (mode === 'collect') {
    await writeFile(path, JSON.stringify(await collectBaseline(), null, 2) + '\n', { mode: 0o600 });
    console.log(`Wrote inventory to ${path}. Phase 0 remains closed pending verified evidence.`);
  } else {
    const result = evaluateCostGate(JSON.parse(await readFile(path, 'utf8')));
    console.log(JSON.stringify(result, null, 2));
    if (!result.passed) process.exitCode = 1;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    if (error instanceof VercelTargetError) console.error(error.message);
    else console.error('Cost baseline failed; check CLI access, arguments, and output permissions.');
    process.exitCode = 1;
  });
}
