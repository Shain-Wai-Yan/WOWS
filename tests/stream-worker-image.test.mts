import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const repo = fileURLToPath(new URL('../', import.meta.url));
const dockerfile = await readFile(join(repo, 'services/stream-worker/Dockerfile'), 'utf8');

async function stageImage(includeVenueRegistry = true) {
  const root = await mkdtemp(join(tmpdir(), 'wows-stream-image-'));
  for (const [, source, target] of dockerfile.matchAll(/^COPY (\S+) (\S+)$/gm)) {
    if (!includeVenueRegistry && source === 'lib/market-engine/types.ts') continue;
    await cp(join(repo, source), join(root, target), { recursive: true });
  }
  return root;
}

async function freePort() {
  const server = createServer(); server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address(); assert.ok(address && typeof address !== 'string');
  const port = address.port;
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

function start(root: string, port: number) {
  // No real upstream connections or credentials are needed to verify packaging.
  const preload = 'data:text/javascript,' + encodeURIComponent('globalThis.WebSocket = class { static OPEN = 1; readyState = 0; addEventListener() {} close() {} send() {} };');
  return spawn(process.execPath, ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', '--import', preload, 'src/index.ts'], {
    cwd: join(root, 'services/stream-worker'),
    env: { PATH: process.env.PATH, PORT: String(port), NODE_ENV: 'production', FINNHUB_STREAM_KEYS: '', ALLOWED_ORIGINS: 'https://example.invalid', STREAM_WORKER_TOKEN_SECRET: 'packaging-test-only' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

test('the packaged worker boots and serves health with only Docker COPY contents', { timeout: 10000 }, async () => {
  const root = await stageImage(); const port = await freePort();
  const child = start(root, port);
  let output = ''; let errors = '';
  child.stderr.on('data', (chunk) => { errors += chunk; });
  const closed = once(child, 'close');
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Worker startup timed out: ${errors}`)), 5000);
      child.stdout.on('data', (chunk) => {
        output += chunk;
        if (output.includes('[worker] listening')) { clearTimeout(timer); resolve(); }
      });
      child.once('error', (error) => { clearTimeout(timer); reject(error); });
      child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Worker exited ${code}: ${errors}`)); });
    });
    const response = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(2000) });
    assert.equal(response.status, 200);
    const health = await response.json();
    assert.equal(health.ok, true); assert.equal(health.clients, 0); assert.equal(health.keys, 0);
    assert.ok(!errors.includes('ERR_MODULE_NOT_FOUND'));
  } finally {
    child.kill('SIGTERM');
    const force = setTimeout(() => child.kill('SIGKILL'), 2000);
    await closed; clearTimeout(force);
    await rm(root, { recursive: true, force: true });
  }
});

test('reproduces the Northflank startup crash when the venue registry is missing', { timeout: 10000 }, async () => {
  const root = await stageImage(false); const child = start(root, 0);
  let errors = ''; child.stderr.on('data', (chunk) => { errors += chunk; });
  try {
    const [code] = await once(child, 'close');
    assert.equal(code, 1);
    assert.match(errors, /ERR_MODULE_NOT_FOUND/);
    assert.match(errors, /lib\/market-engine\/types\.ts/);
  } finally { child.kill('SIGKILL'); await rm(root, { recursive: true, force: true }); }
});
