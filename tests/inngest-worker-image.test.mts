import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { buildInngestWorker } from '../services/inngest-worker/build.mjs';
import {
  assertProductionSigningConfig,
  resolveWorkerConfig,
} from '../services/inngest-worker/src/index.ts';
import {
  ALL_FUNCTIONS,
  AUTH_FUNCTIONS,
  CRON_FUNCTIONS,
  resolveInngestFunctions,
} from '../lib/inngest/registry.ts';
import { INNGEST_DEFAULT_APP_ID, resolveInngestAppId } from '../lib/inngest/client.ts';

const repo = fileURLToPath(new URL('../', import.meta.url));
const workerDir = join(repo, 'services/inngest-worker');

test('news refresh is unregistered by default and activates only for an approved Cloud Run configuration', () => {
  assert.equal(resolveWorkerConfig({}).functionIds.length, 5);
  const approved = { K_SERVICE: 'worker', NEWS_REFRESH_BUDGET_APPROVED: 'true', NEWS_REFRESH_SCHEDULE: '15m' };
  assert.equal(resolveWorkerConfig(approved).functionIds.length, 6);
  assert.ok(resolveWorkerConfig(approved).functionIds.some((id) => id.endsWith('-market-news-refresh')));
  assert.equal(resolveWorkerConfig({ ...approved, NEWS_REFRESH_SCHEDULE: 'off' }).functionIds.length, 5);
  assert.equal(resolveInngestFunctions('auth', approved).length, 2);
  assert.equal(resolveInngestFunctions('none', approved).length, 0);
  assert.throws(() => resolveWorkerConfig({ ...approved, VERCEL: '1' }), /Cloud Run/);
});

test('macro sync functions stay off by default and activate only on approved Cloud Run host', () => {
  const macroEnv = {
    K_SERVICE: 'worker',
    MACRO_SYNC_BUDGET_APPROVED: 'true',
    MACRO_MARKET_SYNC_SCHEDULE: 'hourly',
    MACRO_RATES_SYNC_SCHEDULE: 'daily',
    MACRO_RELEASE_SYNC_SCHEDULE: 'weekly',
  };
  const cfg = resolveWorkerConfig(macroEnv);
  assert.equal(cfg.functionIds.length, 8);
  assert.ok(cfg.functionIds.some((id) => id.endsWith('-macro-market-refresh')));
  assert.ok(cfg.functionIds.some((id) => id.endsWith('-macro-rates-refresh')));
  assert.ok(cfg.functionIds.some((id) => id.endsWith('-macro-global-release-etl')));
  assert.equal(resolveInngestFunctions('cron', macroEnv).length, 6);
  assert.equal(resolveInngestFunctions('auth', macroEnv).length, 2);
  assert.throws(() => resolveWorkerConfig({ ...macroEnv, VERCEL: '1' }), /Cloud Run/);
});

test('telemetry stays disabled without an explicit approved Cloud Run configuration', () => {
  assert.equal(resolveWorkerConfig({}).telemetryEnabled, false);
  const env = { TELEMETRY_INGEST_ENABLED: 'true', TELEMETRY_BUDGET_APPROVED: 'true', K_SERVICE: 'worker', BOT_API_KEY: 'test', BOT_REGISTERED_ID: 'bot-a', MONGODB_URI: 'configured', BACKUP_GATE_ENABLED: 'true' };
  assert.equal(resolveWorkerConfig(env).telemetryEnabled, true);
  assert.throws(() => resolveWorkerConfig({ ...env, TELEMETRY_BUDGET_APPROVED: 'false' }), /approved Cloud Run/);
  assert.throws(() => resolveWorkerConfig({ ...env, BACKUP_GATE_ENABLED: 'false' }), /backup write gate/);
});

function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalizeJson).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalizeJson(v)}`).join(',')}}`;
}

function signInngestRequest(body: string, signingKey: string): string {
  const ts = String(Math.round(Date.now() / 1000));
  const rawKey = signingKey.replace(/^signkey-\w+-/, '');
  const canonical = body ? canonicalizeJson(JSON.parse(body)) : '';
  const mac = createHmac('sha256', rawKey).update(canonical).update(ts).digest('hex');
  return `t=${ts}&s=${mac}`;
}

async function freePort(): Promise<number> {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const port = address.port;
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

test('Inngest registry preserves wows-background-jobs App ID, function IDs, and concurrency guards', async () => {
  assert.equal(INNGEST_DEFAULT_APP_ID, 'wows-background-jobs');
  assert.equal(resolveInngestAppId({}), 'wows-background-jobs');
  assert.equal(
    resolveInngestAppId({ INNGEST_APP_ID: '  wows-staging-worker  ' }),
    'wows-staging-worker',
  );

  assert.equal(ALL_FUNCTIONS.length, 5);
  assert.equal(CRON_FUNCTIONS.length, 3);
  assert.equal(AUTH_FUNCTIONS.length, 2);

  assert.deepEqual(
    resolveInngestFunctions('all').map((fn) => fn.id('wows-background-jobs')),
    [
      'wows-background-jobs-sign-up-email',
      'wows-background-jobs-daily-news-summary',
      'wows-background-jobs-warm-daily-bars',
      'wows-background-jobs-expire-unverified-registration',
      'wows-background-jobs-sync-core-macro-regime',
    ],
  );

  assert.deepEqual(
    resolveInngestFunctions('cron').map((fn) => fn.id('wows-background-jobs')),
    [
      'wows-background-jobs-daily-news-summary',
      'wows-background-jobs-warm-daily-bars',
      'wows-background-jobs-sync-core-macro-regime',
    ],
  );

  assert.deepEqual(
    resolveInngestFunctions('auth').map((fn) => fn.id('wows-background-jobs')),
    [
      'wows-background-jobs-sign-up-email',
      'wows-background-jobs-expire-unverified-registration',
    ],
  );

  // Verify every function in lib/inngest/functions.ts configures explicit concurrency protection
  const functionsSource = await readFile(join(repo, 'lib/inngest/functions.ts'), 'utf8');
  assert.match(functionsSource, /id:\s*'sign-up-email',\s*concurrency:\s*\{\s*limit:\s*5\s*\}/);
  assert.match(functionsSource, /id:\s*'daily-news-summary',\s*concurrency:\s*\{\s*limit:\s*1\s*\}/);
  assert.match(functionsSource, /id:\s*'warm-daily-bars'[\s\S]*?concurrency:\s*\{\s*limit:\s*1\s*\}/);
  assert.match(functionsSource, /id:\s*'expire-unverified-registration',\s*concurrency:\s*\{\s*limit:\s*5\s*\}/);
  assert.match(functionsSource, /id:\s*'sync-core-macro-regime',\s*concurrency:\s*\{\s*limit:\s*1\s*\}/);
});

test('partial scopes get isolated App IDs; unknown scopes fail loudly; none serves nothing', () => {
  // Same App ID + different function subsets = each sync deletes the other's functions.
  assert.equal(resolveInngestAppId({ INNGEST_SERVE_SCOPE: 'cron' }), 'wows-background-jobs-cron');
  assert.equal(resolveInngestAppId({ INNGEST_SERVE_SCOPE: 'auth-only' }), 'wows-background-jobs-auth');
  assert.equal(
    resolveInngestAppId({ INNGEST_SERVE_SCOPE: 'cron', INNGEST_APP_ID: 'wows-background-jobs-cron' }),
    'wows-background-jobs-cron',
  );
  // all/none keep the base ID so existing function IDs and in-flight runs survive.
  assert.equal(resolveInngestAppId({ INNGEST_SERVE_SCOPE: 'all' }), 'wows-background-jobs');
  assert.equal(resolveInngestAppId({ INNGEST_SERVE_SCOPE: 'none' }), 'wows-background-jobs');

  assert.deepEqual(resolveInngestFunctions('none'), []);
  assert.throws(() => resolveInngestFunctions('crons'), /Unknown INNGEST_SERVE_SCOPE/);
  assert.equal(resolveInngestFunctions(undefined).length, 5);
});

test('worker refuses to boot with zero functions (would archive every function on sync)', async () => {
  const { runCli } = await import('../services/inngest-worker/src/index.ts');
  await assert.rejects(
    runCli(['node', 'index.mjs', '--check'], { INNGEST_SERVE_SCOPE: 'none' } as NodeJS.ProcessEnv),
    /0 functions registered/,
  );
});

test('production signing key guard fails closed without INNGEST_SIGNING_KEY', () => {
  const missingKeyConfig = resolveWorkerConfig({
    NODE_ENV: 'production',
    PORT: '8080',
  });
  assert.throws(
    () => assertProductionSigningConfig(missingKeyConfig),
    /INNGEST_SIGNING_KEY is required when NODE_ENV=production/,
  );

  const validConfig = resolveWorkerConfig({
    NODE_ENV: 'production',
    PORT: '8080',
    INNGEST_SIGNING_KEY: 'signkey-prod-123456',
  });
  assert.doesNotThrow(() => assertProductionSigningConfig(validConfig));
});

test('esbuild compiles standalone worker, verifies dependencies against lockfile, and passes --check without secrets', { timeout: 20000 }, async () => {
  const buildResult = await buildInngestWorker();
  assert.ok(buildResult.bundleBytes > 50_000, 'Compiled bundle should contain application code');

  const [pkgRaw, lockRaw, dockerfileRaw, cloudbuildRaw] = await Promise.all([
    readFile(join(workerDir, 'package.json'), 'utf8'),
    readFile(join(workerDir, 'package-lock.json'), 'utf8'),
    readFile(join(workerDir, 'Dockerfile'), 'utf8'),
    readFile(join(workerDir, 'cloudbuild.yaml'), 'utf8'),
  ]);
  await access(buildResult.outFile);

  const pkg = JSON.parse(pkgRaw);
  const lock = JSON.parse(lockRaw);
  for (const ext of buildResult.externalPackages) {
    assert.ok(pkg.dependencies[ext], `Missing ${ext} in services/inngest-worker/package.json`);
    assert.ok(
      lock.packages?.[`node_modules/${ext}`],
      `Missing ${ext} in services/inngest-worker/package-lock.json`,
    );
  }

  // Verify Dockerfile uses npm ci --omit=dev without --ignore-scripts and runs non-hanging --check
  assert.match(dockerfileRaw, /npm ci --omit=dev/);
  assert.doesNotMatch(dockerfileRaw, /--ignore-scripts/);
  assert.match(dockerfileRaw, /RUN node dist\/index\.mjs --check/);

  // Verify Cloud Run flags in cloudbuild.yaml
  assert.match(cloudbuildRaw, /--cpu-throttling/);
  assert.match(cloudbuildRaw, /--allow-unauthenticated/);
  assert.match(cloudbuildRaw, /--memory=1Gi/);
  assert.match(cloudbuildRaw, /--max-instances=2/);
  // Cloud Run capacity (max-instances x concurrency) must cover the sum of
  // every function's Inngest concurrency limit, or bursts get 429'd.
  const concurrency = Number(cloudbuildRaw.match(/--concurrency=(\d+)/)?.[1]);
  const maxInstances = Number(cloudbuildRaw.match(/--max-instances=(\d+)/)?.[1]);
  const functionsSrc = await readFile(join(repo, 'lib/inngest/functions.ts'), 'utf8');
  const inngestLimit = [...functionsSrc.matchAll(/concurrency:\s*\{\s*limit:\s*(\d+)/g)]
    .reduce((sum, m) => sum + Number(m[1]), 0);
  assert.ok(
    concurrency * maxInstances >= inngestLimit,
    `Cloud Run capacity ${maxInstances}x${concurrency} < Inngest concurrency sum ${inngestLimit}`,
  );
  // --set-env-vars replaces the whole env on each deploy and wipes secrets.
  assert.doesNotMatch(cloudbuildRaw, /^\s*-\s*'--set-env-vars/m);
  assert.match(cloudbuildRaw, /--update-env-vars=/);

  // Run the compiled bundle with --check in production mode WITHOUT INNGEST_SIGNING_KEY (simulating docker build)
  const checkChild = spawn(process.execPath, [buildResult.outFile, '--check'], {
    cwd: workerDir,
    env: { PATH: process.env.PATH, NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdout = '';
  let stderr = '';
  checkChild.stdout.on('data', (chunk) => { stdout += chunk; });
  checkChild.stderr.on('data', (chunk) => { stderr += chunk; });

  const [exitCode] = await once(checkChild, 'close');
  assert.equal(exitCode, 0, `--check failed with stderr: ${stderr}`);
  assert.match(stdout, /\[inngest-worker\] check ok: appId=wows-background-jobs scope=all/);
});

test('compiled worker boots under standard Node, serves health and /api/inngest introspection, and shuts down cleanly', { timeout: 20000 }, async () => {
  const { outFile } = await buildInngestWorker();
  const port = await freePort();

  const child = spawn(process.execPath, ['--enable-source-maps', outFile], {
    cwd: workerDir,
    env: {
      PATH: process.env.PATH,
      PORT: String(port),
      NODE_ENV: 'production',
      INNGEST_SIGNING_KEY: 'signkey-test-0123456789abcdef0123456789abcdef',
      INNGEST_EVENT_KEY: 'test-event-key',
      GEMINI_API_KEY: 'test-gemini-key',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const closed = once(child, 'close');

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Worker startup timed out. stdout=${stdout} stderr=${stderr}`)),
        8000,
      );
      child.stdout.on('data', () => {
        if (stdout.includes('[inngest-worker] listening on port')) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.once('error', (err) => { clearTimeout(timer); reject(err); });
      child.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Worker exited early (${code}): ${stderr}`));
      });
    });

    // 1. Verify /health and /health/live
    const healthRes = await fetch(`http://127.0.0.1:${port}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.appId, 'wows-background-jobs');
    assert.equal(health.scope, 'all');
    assert.equal(health.functionCount, 5);
    assert.equal(health.signingConfigured, true);

    const liveRes = await fetch(`http://127.0.0.1:${port}/health/live`, {
      signal: AbortSignal.timeout(3000),
    });
    assert.equal(liveRes.status, 200);

    // 2. Unsigned requests to /api/inngest in production must be rejected (401)
    const unsignedGet = await fetch(`http://127.0.0.1:${port}/api/inngest`, {
      signal: AbortSignal.timeout(3000),
    });
    assert.equal(unsignedGet.status, 401);

    // 3. Signed GET introspection request via inngest/node v3.54.2 adapter succeeds (200)
    const signingKey = 'signkey-test-0123456789abcdef0123456789abcdef';
    const signedGet = await fetch(`http://127.0.0.1:${port}/api/inngest`, {
      headers: {
        'x-inngest-signature': signInngestRequest('', signingKey),
      },
      signal: AbortSignal.timeout(3000),
    });
    assert.equal(signedGet.status, 200);
    const introspection = await signedGet.json();
    assert.equal(introspection.function_count, 5);
    assert.equal(introspection.has_signing_key, true);
    assert.equal(introspection.authentication_succeeded, true);
    assert.equal(introspection.app_id, 'wows-background-jobs');
    assert.equal(introspection.mode, 'cloud');

    // 4. Signed PUT in-band registration returns all 5 function configs and step definitions
    const syncBody = JSON.stringify({ url: `http://127.0.0.1:${port}/api/inngest` });
    const signedPut = await fetch(`http://127.0.0.1:${port}/api/inngest`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        'x-inngest-sync-kind': 'in_band',
        'x-inngest-signature': signInngestRequest(syncBody, signingKey),
      },
      body: syncBody,
      signal: AbortSignal.timeout(3000),
    });
    assert.equal(signedPut.status, 200);
    const registration = await signedPut.json();
    assert.equal(registration.app_id, 'wows-background-jobs');
    assert.equal(registration.functions.length, 5);
    assert.deepEqual(
      registration.functions.map((f: { id: string }) => f.id),
      [
        'wows-background-jobs-sign-up-email',
        'wows-background-jobs-daily-news-summary',
        'wows-background-jobs-warm-daily-bars',
        'wows-background-jobs-expire-unverified-registration',
        'wows-background-jobs-sync-core-macro-regime',
      ],
    );

    // 5. Verify delayed workflow (`expireUnverifiedRegistration`) plans `wait-for-verification` sleep step
    // and resumes to `check-and-delete-unverified` when migrated with existing step state
    const futureIso = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const initialRunPayload = JSON.stringify({
      event: {
        name: 'app/registration.started',
        data: { id: '507f1f77bcf86cd799439011', expiresAt: futureIso },
      },
      events: [
        {
          name: 'app/registration.started',
          data: { id: '507f1f77bcf86cd799439011', expiresAt: futureIso },
        },
      ],
      steps: {},
      ctx: {
        fn_id: 'wows-background-jobs-expire-unverified-registration',
        run_id: '01JTESTMIGRATIONRUN0000001',
        attempt: 0,
        stack: { stack: [], current: 0 },
      },
      version: 1,
      use_api: false,
    });

    const sleepStepRes = await fetch(
      `http://127.0.0.1:${port}/api/inngest?fnId=wows-background-jobs-expire-unverified-registration`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-inngest-signature': signInngestRequest(initialRunPayload, signingKey),
        },
        body: initialRunPayload,
        signal: AbortSignal.timeout(3000),
      },
    );
    assert.equal(sleepStepRes.status, 206);
    const sleepOps = await sleepStepRes.json();
    assert.equal(Array.isArray(sleepOps), true);
    assert.equal(sleepOps.length, 1);
    assert.equal(sleepOps[0].op, 'Sleep');
    assert.equal(sleepOps[0].displayName, 'wait-for-verification');
    assert.equal(sleepOps[0].name, futureIso);

    const sleepStepHashId = sleepOps[0].id as string;
    assert.ok(sleepStepHashId, 'Sleep op must include deterministic step hash id');

    // Simulate Inngest resuming the in-flight sleeping run on Cloud Run after the 24h sleep completes
    const resumePayload = JSON.stringify({
      event: {
        name: 'app/registration.started',
        data: { id: '' }, // Empty id after sleep exits cleanly before DB touch, proving step state advanced past sleep
      },
      events: [
        {
          name: 'app/registration.started',
          data: { id: '' },
        },
      ],
      steps: {
        [sleepStepHashId]: { data: null },
      },
      ctx: {
        fn_id: 'wows-background-jobs-expire-unverified-registration',
        run_id: '01JTESTMIGRATIONRUN0000001',
        attempt: 0,
        stack: { stack: [sleepStepHashId], current: 1 },
      },
      version: 1,
      use_api: false,
    });

    // Also verify with a real user ID that after `wait-for-verification` is in `steps`,
    // the worker plans `check-and-delete-unverified` (not `wait-for-verification` again)
    const resumeWithPlanPayload = JSON.stringify({
      event: {
        name: 'app/registration.started',
        data: { id: '507f1f77bcf86cd799439011', expiresAt: futureIso },
      },
      events: [
        {
          name: 'app/registration.started',
          data: { id: '507f1f77bcf86cd799439011', expiresAt: futureIso },
        },
      ],
      steps: {
        [sleepStepHashId]: { data: null },
      },
      ctx: {
        fn_id: 'wows-background-jobs-expire-unverified-registration',
        run_id: '01JTESTMIGRATIONRUN0000001',
        attempt: 0,
        disable_immediate_execution: true,
        stack: { stack: [sleepStepHashId], current: 1 },
      },
      version: 1,
      use_api: false,
    });

    const resumePlanRes = await fetch(
      `http://127.0.0.1:${port}/api/inngest?fnId=wows-background-jobs-expire-unverified-registration`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-inngest-signature': signInngestRequest(resumeWithPlanPayload, signingKey),
        },
        body: resumeWithPlanPayload,
        signal: AbortSignal.timeout(3000),
      },
    );
    assert.equal(resumePlanRes.status, 206);
    const nextOps = await resumePlanRes.json();
    assert.equal(Array.isArray(nextOps), true);
    assert.equal(nextOps[0].op, 'StepPlanned');
    assert.equal(nextOps[0].displayName, 'check-and-delete-unverified');
    void resumePayload;

    assert.ok(!stderr.includes('ERR_MODULE_NOT_FOUND'), `Unexpected module error: ${stderr}`);
  } finally {
    child.kill('SIGTERM');
    const killTimer = setTimeout(() => child.kill('SIGKILL'), 3000);
    await closed;
    clearTimeout(killTimer);
  }
});
