import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const execFileAsync = promisify(execFile);
const requireFromScript = createRequire(import.meta.url);

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const LOGOS_SOURCE_DIR = join(ROOT, '.cache/logos/v1');
const WRANGLER_CONFIG = join(ROOT, 'services/logos-r2/wrangler.jsonc');
const WRANGLER_PERSIST_DIR = join(ROOT, 'services/logos-r2/.wrangler/state');
const CACHE_CONTROL = 'public, max-age=31536000, immutable';
const CONTENT_TYPE = 'image/png';

const args = new Set(process.argv.slice(2));
const isRemote = args.has('--remote');
const isDryRun = args.has('--dry-run');
const targetBucket = isRemote
  ? process.env.LOGOS_R2_BUCKET || 'wows-logos-prod'
  : process.env.LOGOS_R2_LOCAL_BUCKET || 'wows-logos-local';

async function collectLogoFiles(dir, prefix = 'logos/v1') {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    const key = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...(await collectLogoFiles(fullPath, key)));
    } else if (entry.isFile() && entry.name.endsWith('.png')) {
      files.push({ key, filePath: fullPath });
    }
  }
  return files.sort((a, b) => a.key.localeCompare(b.key));
}

async function runWithConcurrency(items, limit, fn) {
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = index++;
      await fn(items[current]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
}

function getS3LogosClient() {
  const bucket = process.env.LOGOS_R2_BUCKET;
  const endpoint = process.env.LOGOS_R2_ENDPOINT;
  const accessKeyId = process.env.LOGOS_R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.LOGOS_R2_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) return null;
  return {
    bucket,
    client: new S3Client({
      region: 'auto',
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
    }),
  };
}

async function loadWranglerModule() {
  const candidates = [join(ROOT, 'node_modules/wrangler')];
  const npxRoot = join(homedir(), '.npm/_npx');
  if (existsSync(npxRoot)) {
    const entries = await readdir(npxRoot).catch(() => []);
    for (const entry of entries) {
      candidates.push(join(npxRoot, entry, 'node_modules/wrangler'));
    }
  }
  for (const candidate of candidates) {
    if (!existsSync(join(candidate, 'package.json'))) continue;
    try {
      return requireFromScript(candidate);
    } catch {
      // Try next Wrangler installation.
    }
  }
  return null;
}

async function syncLocalViaPlatformProxy(files) {
  const wranglerMod = await loadWranglerModule();
  if (!wranglerMod?.getPlatformProxy) return false;

  const proxy = await wranglerMod.getPlatformProxy({
    configPath: WRANGLER_CONFIG,
    persist: { path: join(WRANGLER_PERSIST_DIR, 'v3') },
  });
  try {
    for (const file of files) {
      const body = await readFile(file.filePath);
      await proxy.env.LOGOS_BUCKET.put(file.key, new Uint8Array(body), {
        httpMetadata: {
          contentType: CONTENT_TYPE,
          cacheControl: CACHE_CONTROL,
        },
      });
    }
  } finally {
    await proxy.dispose();
  }
  return true;
}

async function putViaWrangler(file, remote) {
  const wranglerArgs = [
    '--offline',
    'wrangler',
    'r2',
    'object',
    'put',
    `${targetBucket}/${file.key}`,
    remote ? '--remote' : '--local',
    ...(remote ? [] : ['--persist-to', WRANGLER_PERSIST_DIR]),
    '-f',
    file.filePath,
    '--ct',
    CONTENT_TYPE,
    '--cc',
    CACHE_CONTROL,
  ];
  await execFileAsync('npx', wranglerArgs, {
    cwd: ROOT,
    env: {
      ...process.env,
      CI: 'true',
      WRANGLER_SEND_METRICS: 'false',
    },
  });
}

async function main() {
  let files;
  try {
    files = await collectLogoFiles(LOGOS_SOURCE_DIR);
  } catch {
    throw new Error(
      `No generated logos found at ${LOGOS_SOURCE_DIR}. Run "npm run build:logos" first.`,
    );
  }

  if (files.length === 0) {
    throw new Error(`No PNG logo files found in ${LOGOS_SOURCE_DIR}. Run "npm run build:logos" first.`);
  }

  if (isDryRun) {
    console.log(
      JSON.stringify(
        {
          mode: isRemote ? 'remote' : 'local',
          bucket: targetBucket,
          persistTo: isRemote ? undefined : WRANGLER_PERSIST_DIR,
          count: files.length,
          sampleKeys: files.slice(0, 5).map((f) => f.key),
        },
        null,
        2,
      ),
    );
    return;
  }

  if (isRemote) {
    const s3 = getS3LogosClient();
    if (s3) {
      await runWithConcurrency(files, 8, async (file) => {
        const body = await readFile(file.filePath);
        await s3.client.send(
          new PutObjectCommand({
            Bucket: s3.bucket,
            Key: file.key,
            Body: body,
            ContentType: CONTENT_TYPE,
            CacheControl: CACHE_CONTROL,
          }),
        );
      });
      console.log(`[logos-r2] Uploaded ${files.length} objects to remote bucket "${s3.bucket}" via S3 API.`);
      return;
    }

    if (!process.env.CLOUDFLARE_API_TOKEN) {
      console.log('[logos-r2] Using existing Wrangler auth (set CLOUDFLARE_API_TOKEN or run `npx wrangler login` if expired).');
    }
    await runWithConcurrency(files, 4, (file) => putViaWrangler(file, true));
    console.log(`[logos-r2] Uploaded ${files.length} objects to remote bucket "${targetBucket}" via Wrangler.`);
    return;
  }

  const usedProxy = await syncLocalViaPlatformProxy(files);
  if (!usedProxy) {
    await runWithConcurrency(files, 1, (file) => putViaWrangler(file, false));
  }
  console.log(
    `[logos-r2] Synced ${files.length} objects into local R2 bucket "${targetBucket}" (${WRANGLER_PERSIST_DIR}).`,
  );
}

main().catch((error) => {
  console.error('[logos-r2] Sync failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

