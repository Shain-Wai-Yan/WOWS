import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { S3Client, CopyObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import {
  activeWritePermits,
  backupDatabases,
  beginBackupDrain,
  createBackupRun,
  freezeBackupGate,
  releaseBackupGate,
  snapshotApplicationCollections,
  updateBackupRun,
} from '../../../database/backup-gate.ts';
import { disconnectFromDatabase } from '../../../database/mongoose.ts';
import { backupFinalPrefix, backupTiers } from '../../../lib/backup/schedule.ts';
import { sendBackupAlert } from '../../../lib/backup/alert.ts';
import { BackupChangeMonitor, isBackupDataChangedError } from './change-monitor.ts';

const FREEZE_LEASE_MS = Number(process.env.BACKUP_FREEZE_LEASE_SECONDS ?? 300) * 1_000;
const CHANGE_STREAM_MAX_AWAIT_MS = 1_000;
const OBSERVER_READY_TIMEOUT_MS = 10_000;
const MAX_CAPTURE_ATTEMPTS = 3;

type BackupConfig = {
  bucket: string;
  recipient: string;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  uri: string;
  database: string;
};

type Deferred = {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: Error) => void;
};

function deferred(): Deferred {
  let resolvePromise: () => void = () => {};
  let rejectPromise: (error: Error) => void = () => {};
  const promise = new Promise<void>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });
  return { promise, resolve: resolvePromise, reject: rejectPromise };
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be configured`);
  return value;
}

function config(): BackupConfig {
  const uri = required('MONGODB_URI');
  return {
    bucket: required('BACKUP_R2_BUCKET'),
    recipient: required('BACKUP_AGE_RECIPIENT'),
    endpoint: required('BACKUP_R2_ENDPOINT'),
    accessKeyId: required('BACKUP_R2_ACCESS_KEY_ID'),
    secretAccessKey: required('BACKUP_R2_SECRET_ACCESS_KEY'),
    uri,
    database: process.env.BACKUP_DATABASE_NAME || new URL(uri.replace(/^mongodb\+srv:/, 'https:').replace(/^mongodb:/, 'https:')).pathname.replace(/^\//, '').split('/')[0] || 'wows',
  };
}

function remaining(deadline: number, reserveMs = 5_000): number {
  const value = deadline - Date.now() - reserveMs;
  if (value <= 0) throw new Error('Backup freeze lease would expire before operation completes');
  return value;
}

function run(command: string, args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stderr.on('data', (chunk) => { output = `${output}${String(chunk)}`.slice(-4_000); });
    const timeout = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
    child.once('error', (error) => { clearTimeout(timeout); reject(error); });
    child.once('exit', (code) => {
      clearTimeout(timeout);
      if (code === 0) resolve();
      else reject(new Error(`${command} exited ${code}: ${output}`));
    });
  });
}

async function sha256(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(file);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function r2(config: BackupConfig): S3Client {
  return new S3Client({
    region: 'auto',
    endpoint: config.endpoint,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
}

async function upload(client: S3Client, bucket: string, key: string, file: string): Promise<void> {
  await new Upload({
    client,
    params: { Bucket: bucket, Key: key, Body: createReadStream(file), ContentType: 'application/octet-stream' },
    leavePartsOnError: false,
  }).done();
}

type Observer = {
  armAfterCatchUp: (timeoutMs: number) => Promise<void>;
  waitForCatchUp: (timeoutMs: number) => Promise<void>;
  assertHealthy: () => void;
  close: () => Promise<void>;
};

async function observeApplicationChanges(runId: string): Promise<Observer> {
  const { app } = await backupDatabases();
  const stream = app.watch([], { fullDocument: 'default', maxAwaitTimeMS: CHANGE_STREAM_MAX_AWAIT_MS, batchSize: 1 });
  const monitor = new BackupChangeMonitor();
  let closed = false;
  let resumeTokenPersisted = false;
  const ready = deferred();
  const catchUp = { current: null as Deferred | null };

  const loop = (async () => {
    try {
      while (!closed) {
        // A getMore already in flight when the permit count reaches zero is
        // not a valid boundary. Only a poll begun afterwards may arm on an
        // empty server batch.
        const startedForBoundary = catchUp.current !== null;
        const event = await stream.tryNext();
        const invalidatingChange = event ? monitor.noteChange() : false;
        const caughtUp = monitor.finishBoundaryPoll(startedForBoundary, Boolean(event));

        if (caughtUp && !stream.resumeToken) {
          throw new Error('Change-stream catch-up batch did not provide a resume token');
        }

        if (stream.resumeToken && (event || !resumeTokenPersisted || caughtUp)) {
          await updateBackupRun(runId, { observerResumeToken: stream.resumeToken });
          resumeTokenPersisted = true;
          ready.resolve();
        }
        if (invalidatingChange) {
          await updateBackupRun(runId, { status: 'invalid', invalidReason: 'application-data-change', invalidatedAt: new Date() });
        }
        if (caughtUp) {
          catchUp.current?.resolve();
          catchUp.current = null;
        }
      }
    } catch (error) {
      if (closed) return;
      const failure = monitor.noteFailure(error);
      ready.reject(failure);
      catchUp.current?.reject(failure);
      await updateBackupRun(runId, { status: 'invalid', invalidReason: `observer-error:${failure.message}`, invalidatedAt: new Date() }).catch(() => {});
    }
  })();

  let readyTimeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      ready.promise,
      new Promise<never>((_, reject) => {
        readyTimeout = setTimeout(
          () => reject(new Error('Change-stream observer did not establish a durable resume token')),
          OBSERVER_READY_TIMEOUT_MS,
        );
      }),
    ]);
  } catch (error) {
    closed = true;
    await stream.close().catch(() => {});
    await loop.catch(() => {});
    throw error;
  } finally {
    if (readyTimeout) clearTimeout(readyTimeout);
  }

  const waitForCatchUp = (timeoutMs: number): Promise<void> => {
    if (catchUp.current) throw new Error('Backup observer catch-up is already pending');
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('A positive observer catch-up timeout is required');
    const boundary = deferred();
    catchUp.current = boundary;
    const timeout = setTimeout(() => {
      if (catchUp.current === boundary) catchUp.current = null;
      boundary.reject(new Error('Change-stream observer did not catch up before the backup deadline'));
    }, timeoutMs);
    return boundary.promise.finally(() => clearTimeout(timeout));
  };

  return {
    armAfterCatchUp: (timeoutMs) => {
      monitor.notifyDrained();
      return waitForCatchUp(timeoutMs);
    },
    waitForCatchUp,
    assertHealthy: () => monitor.assertHealthy(),
    close: async () => {
      closed = true;
      catchUp.current?.reject(new Error('Change-stream observer closed before catch-up completed'));
      catchUp.current = null;
      await stream.close();
      await loop;
    },
  };
}

async function main(): Promise<void> {
  if (process.env.BACKUP_GATE_ENABLED !== 'true') throw new Error('BACKUP_GATE_ENABLED=true is required');
  const cfg = config();
  const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID()}`;
  const started = Date.now();
  const deadline = started + FREEZE_LEASE_MS;
  const stagingPrefix = `staging/${runId}`;
  const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'wows-backup-'));
  const observer = { current: null as Observer | null };
  let gateOwned = false;
  let gateAcquiredAt = 0;
  let frozenDurationMs = 0;
  const archive = path.join(temporaryDirectory, 'application.archive.gz');
  const encryptedArchive = `${archive}.age`;
  let snapshot: Awaited<ReturnType<typeof snapshotApplicationCollections>> | null = null;

  try {
    await createBackupRun(runId);
    for (let attempt = 1; attempt <= MAX_CAPTURE_ATTEMPTS; attempt += 1) {
      try {
        const activeObserver = await observeApplicationChanges(runId);
        observer.current = activeObserver;
        await beginBackupDrain(runId, FREEZE_LEASE_MS);
        gateOwned = true;
        gateAcquiredAt = Date.now();
        while (await activeWritePermits() > 0) {
          activeObserver.assertHealthy();
          await new Promise((resolve) => setTimeout(resolve, 250));
          remaining(deadline);
        }

        // Drain every delayed event from already-admitted writes. An empty
        // MongoDB batch from a poll begun after permits reached zero is the
        // causal boundary; this does not assume an Atlas-to-job latency.
        await activeObserver.armAfterCatchUp(remaining(deadline));
        await freezeBackupGate(runId);
        activeObserver.assertHealthy();

        await run('mongodump', [`--uri=${cfg.uri}`, `--db=${cfg.database}`, `--archive=${archive}`, '--gzip'], remaining(deadline));
        snapshot = await snapshotApplicationCollections();
        await activeObserver.waitForCatchUp(remaining(deadline));
        activeObserver.assertHealthy();

        // The database-backed artifact and its metadata snapshot are now fixed.
        // Encryption and R2 transfer use only local files, so writes can resume.
        await activeObserver.close();
        observer.current = null;
        await releaseBackupGate(runId);
        gateOwned = false;
        frozenDurationMs += Date.now() - gateAcquiredAt;
        break;
      } catch (error) {
        await observer.current?.close().catch(() => {});
        observer.current = null;
        if (gateOwned) {
          frozenDurationMs += Date.now() - gateAcquiredAt;
          await releaseBackupGate(runId);
          gateOwned = false;
        }
        if (!isBackupDataChangedError(error) || attempt === MAX_CAPTURE_ATTEMPTS) throw error;

        // MongoDB TTL deletion is outside the application permit system. A
        // bounded retry handles a sweep that overlaps capture without ever
        // accepting a dump whose protected interval contained a write.
        await updateBackupRun(runId, {
          status: 'retrying',
          captureAttempt: attempt + 1,
          retryReason: error.message,
          retriedAt: new Date(),
        });
        await fs.rm(archive, { force: true });
        snapshot = null;
        console.warn(`[database-backup] retrying capture run=${runId} attempt=${attempt + 1}`);
      }
    }
    if (!snapshot) throw new Error('Database capture did not produce a collection snapshot');

    await run('age', ['-r', cfg.recipient, '-o', encryptedArchive, archive], remaining(deadline));
    const manifest = {
      version: 1,
      runId,
      createdAt: new Date().toISOString(),
      sourceDatabase: snapshot.database,
      ageRecipient: cfg.recipient,
      archiveSha256: await sha256(archive),
      encryptedArchiveSha256: await sha256(encryptedArchive),
      collections: snapshot.collections,
      tiers: backupTiers(new Date()),
    };
    const manifestPath = path.join(temporaryDirectory, 'manifest.json');
    const encryptedManifest = `${manifestPath}.age`;
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), { mode: 0o600 });
    await run('age', ['-r', cfg.recipient, '-o', encryptedManifest, manifestPath], remaining(deadline));

    const client = r2(cfg);
    await upload(client, cfg.bucket, `${stagingPrefix}/application.archive.gz.age`, encryptedArchive);
    await upload(client, cfg.bucket, `${stagingPrefix}/manifest.json.age`, encryptedManifest);
    const staged = await client.send(new HeadObjectCommand({ Bucket: cfg.bucket, Key: `${stagingPrefix}/application.archive.gz.age` }));
    if (!staged.ContentLength || staged.ContentLength <= 0) throw new Error('Staged R2 archive is empty');

    const now = new Date();
    for (const tier of backupTiers(now)) {
      const prefix = `${backupFinalPrefix(tier, now)}/${runId}`;
      for (const name of ['application.archive.gz.age', 'manifest.json.age']) {
        await client.send(new CopyObjectCommand({
          Bucket: cfg.bucket,
          Key: `${prefix}/${name}`,
          CopySource: `${cfg.bucket}/${stagingPrefix}/${name}`,
        }));
      }
    }
    await updateBackupRun(runId, { status: 'completed', completedAt: new Date(), frozenDurationMs, manifest });
    console.log(`[database-backup] completed run=${runId} durationMs=${Date.now() - started}`);
  } catch (error) {
    await updateBackupRun(runId, { status: 'failed', failure: error instanceof Error ? error.message : String(error), failedAt: new Date() }).catch(() => {});
    throw error;
  } finally {
    await observer.current?.close().catch(() => {});
    if (gateOwned) await releaseBackupGate(runId).catch(() => {});
    await disconnectFromDatabase().catch(() => {});
    await fs.rm(temporaryDirectory, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((error) => {
  console.error('[database-backup] failed', error);
  sendBackupAlert('backup-failed', error instanceof Error ? error.message : String(error)).catch(() => {});
  process.exitCode = 1;
});
