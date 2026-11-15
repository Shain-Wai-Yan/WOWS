import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveOperatingMode } from '../lib/cost-control/budget.mjs';

const exec = promisify(execFile);
const PROJECT = 'wows-512514', REGION = 'us-central1', SERVICE = 'wows-inngest-worker', APP = 'wows-background-jobs';
const EXISTING_FUNCTIONS = ['sign-up-email', 'daily-news-summary', 'warm-daily-bars', 'expire-unverified-registration', 'sync-core-macro-regime'];
const matches = (fn, id) => [fn.id, fn.slug].some((value) => typeof value === 'string' && (value === id || value.endsWith(`-${id}`)));

/** All external mutations are explicit and opt-in; default execution is a plan. */
export async function reconcileCostControls(evidence, options = {}) {
  const env = options.env ?? process.env;
  const decision = deriveOperatingMode(evidence, options.now ?? new Date());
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
  if (before.some((fn) => ![...EXISTING_FUNCTIONS, 'market-news-refresh'].some((id) => matches(fn, id)))) {
    throw new Error('Unknown active Inngest functions; refusing a potentially destructive sync');
  }
  if (!EXISTING_FUNCTIONS.every((id) => before.some((fn) => matches(fn, id)))) throw new Error('Existing lifecycle/cron registry is incomplete');
  const service = JSON.parse(await run(['run', 'services', 'describe', SERVICE, `--project=${PROJECT}`, `--region=${REGION}`, '--format=json', '--quiet']));
  const traffic = service.status?.traffic;
  if (!Array.isArray(traffic) || traffic.length !== 1 || !traffic[0].latestRevision || traffic[0].percent !== 100) throw new Error('Refusing to interrupt split or pinned revision traffic');
  const vars = Object.fromEntries((service.spec?.template?.spec?.containers?.[0]?.env ?? []).map((v) => [v.name, v.value]));
  if ((vars.INNGEST_SERVE_SCOPE || 'all') !== 'all' || (vars.INNGEST_APP_ID || APP) !== APP) throw new Error('Unexpected Inngest app identity or scope');
  const url = new URL(service.status.url);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.run.app')) throw new Error('Unexpected Cloud Run serve URL');
  // Never override an operator's explicit stop while automatically recovering.
  if (vars.NEWS_REFRESH_OPERATOR_ENABLED !== 'true' || vars.NEWS_REFRESH_BUDGET_APPROVED !== 'true') result.schedule = 'off';
  const encoded = Buffer.from(JSON.stringify(evidence ?? null)).toString('base64');
  const patch = `NEWS_REFRESH_SCHEDULE=${result.schedule},COST_CONTROL_ENFORCEMENT=true,COST_CONTROL_EVIDENCE_B64=${encoded}`;
  // update-env-vars merges only these controls; it preserves secret bindings,
  // image, resource limits and the rest of the service configuration.
  await run(['run', 'services', 'update', SERVICE, `--project=${PROJECT}`, `--region=${REGION}`, `--update-env-vars=${patch}`, '--quiet']);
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
