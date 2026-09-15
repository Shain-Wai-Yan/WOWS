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

const FREEZE_LEASE_MS = Number(process.env.BACKUP_FREEZE_LEASE_SECONDS ?? 300) * 1_000;
const QUIET_WAIT_MS = 1_500;

type BackupConfig = {
  bucket: string;
  recipient: string;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  uri: string;
  database: string;
};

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

type Observer = { assertHealthy: () => void; close: () => Promise<void> };

async function observeApplicationChanges(runId: string): Promise<Observer> {
  const { app } = await backupDatabases();
  const stream = app.watch([], { fullDocument: 'default', maxAwaitTimeMS: 1_000, batchSize: 1 });
  let failure: Error | null = null;
  let invalidated = false;
  let closed = false;

  const loop = (async () => {
    try {
      while (!closed) {
        const event = await stream.tryNext();
        if (stream.resumeToken) await updateBackupRun(runId, { observerResumeToken: stream.resumeToken });
        if (event) {
          invalidated = true;
          await updateBackupRun(runId, { status: 'invalid', invalidReason: 'application-data-change', invalidatedAt: new Date() });
        }
      }
    } catch (error) {
      if (closed) return;
      failure = error instanceof Error ? error : new Error(String(error));
      await updateBackupRun(runId, { status: 'invalid', invalidReason: `observer-error:${failure.message}`, invalidatedAt: new Date() }).catch(() => {});
    }
  })();

  await new Promise((resolve) => setTimeout(resolve, QUIET_WAIT_MS));
  if (!stream.resumeToken) {
    closed = true;
    await stream.close().catch(() => {});
    await loop.catch(() => {});
    throw new Error('Change-stream observer did not establish a durable resume token');
  }

  return {
    assertHealthy: () => {
      if (failure) throw failure;
      if (invalidated) throw new Error('Application data changed during backup freeze');
    },
    close: async () => {
      closed = true;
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
  let observer: Observer | null = null;

  try {
    await createBackupRun(runId);
    observer = await observeApplicationChanges(runId);
    await beginBackupDrain(runId, FREEZE_LEASE_MS);
    while (await activeWritePermits() > 0) {
      observer.assertHealthy();
      await new Promise((resolve) => setTimeout(resolve, 250));
      remaining(deadline);
    }
    await freezeBackupGate(runId);
    await new Promise((resolve) => setTimeout(resolve, QUIET_WAIT_MS));
    observer.assertHealthy();

    const archive = path.join(temporaryDirectory, 'application.archive.gz');
    const encryptedArchive = `${archive}.age`;
    await run('mongodump', [`--uri=${cfg.uri}`, `--db=${cfg.database}`, `--archive=${archive}`, '--gzip'], remaining(deadline));
    observer.assertHealthy();
    await run('age', ['-r', cfg.recipient, '-o', encryptedArchive, archive], remaining(deadline));
    const snapshot = await snapshotApplicationCollections();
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
    observer.assertHealthy();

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
    observer.assertHealthy();
    await updateBackupRun(runId, { status: 'completed', completedAt: new Date(), frozenDurationMs: Date.now() - started, manifest });
    console.log(`[database-backup] completed run=${runId} durationMs=${Date.now() - started}`);
  } catch (error) {
    await updateBackupRun(runId, { status: 'failed', failure: error instanceof Error ? error.message : String(error), failedAt: new Date() }).catch(() => {});
    throw error;
  } finally {
    await observer?.close().catch(() => {});
    await releaseBackupGate(runId).catch(() => {});
    await disconnectFromDatabase().catch(() => {});
    await fs.rm(temporaryDirectory, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((error) => {
  console.error('[database-backup] failed', error);
  sendBackupAlert('backup-failed', error instanceof Error ? error.message : String(error)).catch(() => {});
  process.exitCode = 1;
});
