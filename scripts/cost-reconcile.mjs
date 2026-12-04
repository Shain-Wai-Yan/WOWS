import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveOperatingMode } from '../lib/cost-control/budget.mjs';

const exec = promisify(execFile);
const PROJECT = 'wows-512514', REGION = 'us-central1', SERVICE = 'wows-inngest-worker', APP = 'wows-background-jobs';
const EXISTING_FUNCTIONS = ['sign-up-email', 'daily-news-summary', 'warm-daily-bars', 'expire-unverified-registration', 'sync-core-macro-regime'];
const OPTIONAL_FUNCTIONS = ['market-news-refresh', 'macro-market-refresh', 'macro-rates-refresh', 'macro-global-release-etl'];
const matches = (fn, id) => [fn.id, fn.slug].some((value) => typeof value === 'string' && (value === id || value.endsWith(`-${id}`)));

/** All external mutations are explicit and opt-in; default execution is a plan. */
export async function reconcileCostControls(evidence, options = {}) {
  const env = options.env ?? process.env;
  const now = options.now ?? new Date();
  const decision = deriveOperatingMode(evidence, now, options.previousState);
  const result = { ...decision, applied: false, synced: false, schedule: decision.mode === 'normal' ? '15m' : decision.mode === 'hourly' ? 'hourly' : 'off' };
  if (!options.apply) return result;
  if (env.COST_CONTROL_INITIAL_GATE_PASSED !== 'true') throw new Error('Initial Phase 0 review is required before automated configuration changes');
  const key = env.INNGEST_API_KEY || env.INNGEST_SIGNING_KEY;
  if (!key) throw new Error('Inngest API authentication is required for verified synchronization');
  const run = options.run ?? (async (args) => (await exec('gcloud', args, { timeout: 120_000, maxBuffer: 4 * 1024 * 1024 })).stdout);
  const fetcher = options.fetch ?? fetch;
  const pause = options.pause ?? ((ms) => new Promise((resolvePause) => setTimeout(resolvePause, ms)));
  const api = async (path, body) => {
    const response = await fetcher(`https://api.inngest.com/v2/apps/${APP}${path}`, {
      method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error('Inngest reconciliation API request failed');
    return response.json();
  };
  const listFunctions = async () => {
    const response = await api('/functions?limit=100');
    if (!Array.isArray(response.data) || response.page?.hasMore) throw new Error('Incomplete Inngest registry; refusing to sync');
    return response.data.filter((fn) => !fn.isArchived);
  };
  const before = await listFunctions();
  if (before.some((fn) => ![...EXISTING_FUNCTIONS, ...OPTIONAL_FUNCTIONS].some((id) => matches(fn, id)))) {
    throw new Error('Unknown active Inngest functions; refusing a potentially destructive sync');
  }
  if (!EXISTING_FUNCTIONS.every((id) => before.some((fn) => matches(fn, id)))) throw new Error('Existing lifecycle/cron registry is incomplete');
  const service = JSON.parse(await run(['run', 'services', 'describe', SERVICE, `--project=${PROJECT}`, `--region=${REGION}`, '--format=json', '--quiet']));
  const traffic = service.status?.traffic;
  if (!Array.isArray(traffic) || traffic.length !== 1 || !traffic[0].latestRevision || traffic[0].percent !== 100) throw new Error('Refusing to interrupt split or pinned revision traffic');
  const vars = Object.fromEntries((service.spec?.template?.spec?.containers?.[0]?.env ?? []).map((v) => [v.name, v.value]));
  let previous = null;
  try { if (vars.COST_CONTROL_STATE_B64) previous = JSON.parse(Buffer.from(vars.COST_CONTROL_STATE_B64, 'base64').toString('utf8')); }
  catch { previous = { mode: 'invalid' }; }
  const persisted = deriveOperatingMode(evidence, now, previous);
  Object.assign(result, persisted, { schedule: persisted.mode === 'normal' ? '15m' : persisted.mode === 'hourly' ? 'hourly' : 'off' });
  if ((vars.INNGEST_SERVE_SCOPE || 'all') !== 'all' || (vars.INNGEST_APP_ID || APP) !== APP) throw new Error('Unexpected Inngest app identity or scope');
  const url = new URL(service.status.url);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.run.app')) throw new Error('Unexpected Cloud Run serve URL');
  // Never override an operator's explicit stop while automatically recovering.
  if (vars.NEWS_REFRESH_OPERATOR_ENABLED !== 'true' || vars.NEWS_REFRESH_BUDGET_APPROVED !== 'true') result.schedule = 'off';
  const encoded = Buffer.from(JSON.stringify(evidence ?? null)).toString('base64');
  const state = Buffer.from(JSON.stringify(result.state)).toString('base64');
  if (!service.metadata?.resourceVersion) throw new Error('Missing service resourceVersion; refusing an unguarded controller update');
  const patch = { NEWS_REFRESH_SCHEDULE: result.schedule, COST_CONTROL_ENFORCEMENT: 'true',
    COST_CONTROL_EVIDENCE_B64: encoded, COST_CONTROL_STATE_B64: state };
  const containers = service.spec.template.spec.containers;
  containers[0].env = [...(containers[0].env ?? []).filter(v => !(v.name in patch)),
    ...Object.entries(patch).map(([name, value]) => ({ name, value }))];
  // Conditional replacement rejects stale resourceVersion instead of losing a
  // concurrent operator/controller update. Preserve the complete existing spec.
  delete service.status;
  delete service.spec.template.metadata?.name;
  const directory = await mkdtemp(join(tmpdir(), 'wows-cost-'));
  try {
    const path = join(directory, 'service.json');
    await writeFile(path, JSON.stringify(service), { mode: 0o600 });
    await run(['run', 'services', 'replace', path, `--project=${PROJECT}`, `--region=${REGION}`, '--quiet']);
  } finally { await rm(directory, { recursive: true, force: true }); }
  result.applied = true;
  const synced = await api('/syncs', { url: `${url.origin}/api/inngest` });
  let sync = synced.data;
  for (let attempt = 0; sync?.status === 'pending' && attempt < 10; attempt++) {
    if (!sync.id) throw new Error('Missing Inngest sync ID');
    await pause(1000);
    sync = (await api(`/syncs/${encodeURIComponent(sync.id)}`)).data;
  }
  if (!['success', 'duplicate'].includes(sync?.status)) throw new Error('Cloud Run configuration changed but Inngest sync did not complete; check the remote registry');
  const after = await listFunctions();
  const refreshedNews = after.find((fn) => matches(fn, 'market-news-refresh'));
  const expectedCron = result.schedule === 'hourly' ? '0 * * * *' : '*/15 * * * *';
  if (!EXISTING_FUNCTIONS.every((id) => after.some((fn) => matches(fn, id)))
    || Boolean(refreshedNews) !== (result.schedule !== 'off')
    || (refreshedNews && !refreshedNews.triggers?.some((trigger) => trigger.type?.toLowerCase() === 'cron' && trigger.value === expectedCron))) {
    throw new Error('Remote function registry does not match the requested operating mode');
  }
  result.synced = true;
  return result;
}

async function main() {
  const args = process.argv.slice(2);
  const path = args.find((arg) => arg !== '--apply');
  let evidence;
  try { evidence = JSON.parse(path ? await readFile(path, 'utf8') : process.env.COST_CONTROL_EVIDENCE_JSON || 'null'); }
  catch { evidence = null; }
  const result = await reconcileCostControls(evidence, { apply: args.includes('--apply') });
  console.log(JSON.stringify(result, null, 2));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error('Cost reconciliation failed. Inspect service/registry state before retrying; credentials and configuration were not printed.'); process.exitCode = 1; });
}
