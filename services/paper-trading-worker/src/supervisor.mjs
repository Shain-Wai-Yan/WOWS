import { spawn } from 'node:child_process';
import process from 'node:process';

const enabled = /^(1|true|yes)$/i.test(process.env.OBSERVABILITY_EMBEDDED_ENABLED ?? '');
const paperPort = process.env.PORT || '8787';

const requiredWhenEnabled = [
  'OBSERVABILITY_METRICS_TOKEN',
  'GRAFANA_PROMETHEUS_REMOTE_WRITE_URL',
  'GRAFANA_PROMETHEUS_USERNAME',
  'GRAFANA_CLOUD_API_TOKEN',
  'WOWS_STREAM_WORKER_METRICS_TARGET',
];

if (enabled) {
  const missing = requiredWhenEnabled.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    console.error(`[supervisor] embedded observability is enabled but required variables are missing: ${missing.join(', ')}`);
    process.exit(1);
  }
}

const paperWorker = {
  name: 'paper-worker',
  critical: true,
  command: process.execPath,
  args: [
    '--experimental-strip-types',
    '--disable-warning=ExperimentalWarning',
    '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
    'src/index.ts',
  ],
  cwd: '/app/services/paper-trading-worker',
  env: process.env,
};

const alloy = {
  name: 'grafana-alloy',
  critical: false,
  command: '/bin/alloy',
  args: [
    'run',
    '/etc/alloy/config.embedded.alloy',
    '--storage.path=/var/lib/alloy/data',
  ],
  cwd: '/app',
  env: {
    ...process.env,
    // Alloy otherwise derives ~90% of the container limit. On Northflank's
    // 512 MB free service that would starve the paper-trading Node process.
    GOMEMLIMIT: process.env.ALLOY_GOMEMLIMIT || '160MiB',
    WOWS_PAPER_WORKER_METRICS_TARGET: `127.0.0.1:${paperPort}`,
  },
};

const children = new Map();
const restartTimers = new Set();
let shuttingDown = false;
let desiredExitCode = 0;
let alloyRestartDelayMs = 1_000;
let alloyStableTimer = null;

function finishIfStopped() {
  if (shuttingDown && children.size === 0) process.exit(desiredExitCode);
}

function stopAll(signal = 'SIGTERM', exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  desiredExitCode = exitCode;
  for (const timer of restartTimers) clearTimeout(timer);
  restartTimers.clear();
  if (alloyStableTimer) clearTimeout(alloyStableTimer);
  for (const child of children.values()) {
    if (child.exitCode === null && child.signalCode === null) child.kill(signal);
  }
  finishIfStopped();
  const forceExit = setTimeout(() => {
    for (const child of children.values()) {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
    process.exit(desiredExitCode || 1);
  }, 10_000);
  forceExit.unref();
}

function scheduleAlloyRestart() {
  const delay = alloyRestartDelayMs;
  alloyRestartDelayMs = Math.min(alloyRestartDelayMs * 2, 60_000);
  const timer = setTimeout(() => {
    restartTimers.delete(timer);
    if (!shuttingDown) start(alloy);
  }, delay);
  restartTimers.add(timer);
}

function start(spec) {
  const child = spawn(spec.command, spec.args, {
    cwd: spec.cwd,
    env: spec.env,
    stdio: 'inherit',
  });
  children.set(spec.name, child);

  child.once('spawn', () => {
    if (!spec.critical) {
      alloyStableTimer = setTimeout(() => { alloyRestartDelayMs = 1_000; }, 60_000);
      alloyStableTimer.unref();
    }
  });
  child.once('error', () => {
    console.error(`[supervisor] ${spec.name} could not start`);
  });
  child.once('close', (code, signal) => {
    if (children.get(spec.name) === child) children.delete(spec.name);
    if (!spec.critical && alloyStableTimer) {
      clearTimeout(alloyStableTimer);
      alloyStableTimer = null;
    }
    if (shuttingDown) {
      finishIfStopped();
      return;
    }
    if (spec.critical) {
      console.error(`[supervisor] ${spec.name} exited (${signal || code || 0}); restarting the container`);
      stopAll('SIGTERM', code || 1);
      return;
    }
    console.error(`[supervisor] ${spec.name} exited (${signal || code || 0}); paper trading remains online while telemetry restarts`);
    scheduleAlloyRestart();
  });
}

start(paperWorker);
if (enabled) start(alloy);

process.on('SIGTERM', () => stopAll('SIGTERM'));
process.on('SIGINT', () => stopAll('SIGINT'));
