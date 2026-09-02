/**
 * Restores one immutable R2 backup only into an explicitly named non-production
 * MongoDB target. This command deliberately never infers the target from .env.
 */
import { createHash } from 'node:crypto';
import { createWriteStream, promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';

function arg(name: string): string | null {
  return process.argv.find((value) => value.startsWith(`${name}=`))?.slice(name.length + 1) ?? null;
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be configured`);
  return value;
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (code) => code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)));
  });
}

async function download(client: S3Client, bucket: string, key: string, target: string): Promise<void> {
  const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!response.Body) throw new Error(`R2 object has no body: ${key}`);
  const output = createWriteStream(target, { mode: 0o600 });
  await new Promise<void>((resolve, reject) => {
    (response.Body as NodeJS.ReadableStream).pipe(output).once('finish', resolve).once('error', reject);
  });
}

async function sha256(file: string): Promise<string> {
  const bytes = await fs.readFile(file);
  return createHash('sha256').update(bytes).digest('hex');
}

async function main(): Promise<void> {
  const snapshot = arg('--snapshot');
  const targetUri = arg('--target-uri');
  const identity = arg('--identity');
  const commit = process.argv.includes('--commit');
  if (!snapshot || !targetUri || !identity) throw new Error('Usage: restore:database -- --snapshot=<final-prefix> --target-uri=<isolated-uri> --identity=<age-private-key> [--commit]');
  if (targetUri === process.env.MONGODB_URI || /prod|production/i.test(targetUri)) throw new Error('Refusing a production restore target');
  if (!commit) throw new Error('Dry-run only: inspect snapshot and rerun with --commit to restore into an isolated database');

  const bucket = requiredEnv('BACKUP_R2_BUCKET');
  const client = new S3Client({
    region: 'auto', endpoint: requiredEnv('BACKUP_R2_ENDPOINT'),
    credentials: { accessKeyId: requiredEnv('BACKUP_R2_RESTORE_ACCESS_KEY_ID'), secretAccessKey: requiredEnv('BACKUP_R2_RESTORE_SECRET_ACCESS_KEY') },
  });
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'wows-restore-'));
  try {
    const encryptedArchive = path.join(directory, 'application.archive.gz.age');
    const encryptedManifest = path.join(directory, 'manifest.json.age');
    const archive = path.join(directory, 'application.archive.gz');
    const manifest = path.join(directory, 'manifest.json');
    await download(client, bucket, `${snapshot}/application.archive.gz.age`, encryptedArchive);
    await download(client, bucket, `${snapshot}/manifest.json.age`, encryptedManifest);
    await run('age', ['-d', '-i', identity, '-o', archive, encryptedArchive]);
    await run('age', ['-d', '-i', identity, '-o', manifest, encryptedManifest]);
    const metadata = JSON.parse(await fs.readFile(manifest, 'utf8')) as { archiveSha256?: string; encryptedArchiveSha256?: string; sourceDatabase?: string };
    if (metadata.encryptedArchiveSha256 && await sha256(encryptedArchive) !== metadata.encryptedArchiveSha256) {
      throw new Error('Encrypted archive checksum does not match its manifest');
    }
    if (metadata.archiveSha256 && await sha256(archive) !== metadata.archiveSha256) {
      throw new Error('Decrypted archive checksum does not match its manifest');
    }
    await run('mongorestore', [`--uri=${targetUri}`, `--archive=${archive}`, '--gzip', '--drop']);
    console.log(`[database-restore] restored ${metadata.sourceDatabase ?? 'application database'} from ${snapshot}`);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error('[database-restore] failed', error);
  process.exitCode = 1;
});
