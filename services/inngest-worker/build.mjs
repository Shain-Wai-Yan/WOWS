import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { builtinModules } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const workerDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(workerDir, '../..');
const entryPoint = join(workerDir, 'src/index.ts');
const outDir = join(workerDir, 'dist');
const outFile = join(outDir, 'index.mjs');

const BUILTIN_SET = new Set([
  ...builtinModules,
  ...builtinModules.map((mod) => `node:${mod}`),
]);

function packageNameFromSpecifier(specifier) {
  if (specifier.startsWith('@')) {
    const [scope, name] = specifier.split('/');
    return `${scope}/${name}`;
  }
  return specifier.split('/')[0];
}

/**
 * Deterministically extracts a lockfile v3 subgraph for `services/inngest-worker`
 * from the repository's authoritative root `package-lock.json` so every transitive
 * package version and SHA-512 integrity hash matches the root lockfile.
 */
function buildWorkerLockfile(rootLock, workerPkg) {
  const rootPackages = rootLock.packages ?? {};
  const queue = Object.keys(workerPkg.dependencies ?? {});
  const visitedPaths = new Set();

  function resolvePackagePath(fromPath, depName) {
    // Walk up nested node_modules paths to find where npm hoisted `depName`
    let current = fromPath;
    while (current) {
      const candidate = `${current}/node_modules/${depName}`;
      if (rootPackages[candidate]) return candidate;
      const lastNm = current.lastIndexOf('/node_modules/');
      if (lastNm === -1) break;
      current = current.slice(0, lastNm);
    }
    const topLevel = `node_modules/${depName}`;
    if (rootPackages[topLevel]) return topLevel;
    return null;
  }

  const stack = queue.map((dep) => ({ fromPath: '', depName: dep }));
  while (stack.length > 0) {
    const { fromPath, depName } = stack.pop();
    const pkgPath = resolvePackagePath(fromPath, depName);
    if (!pkgPath || visitedPaths.has(pkgPath)) continue;
    visitedPaths.add(pkgPath);

    const entry = rootPackages[pkgPath];
    if (!entry) continue;

    // Also include any nested node_modules children directly under this package path
    const nestedPrefix = `${pkgPath}/node_modules/`;
    for (const key of Object.keys(rootPackages)) {
      if (key.startsWith(nestedPrefix) && !visitedPaths.has(key)) {
        const rest = key.slice(nestedPrefix.length);
        const nestedPkg = rest.startsWith('@')
          ? rest.split('/').slice(0, 2).join('/')
          : rest.split('/')[0];
        stack.push({ fromPath: pkgPath, depName: nestedPkg });
      }
    }

    const allDeps = {
      ...(entry.dependencies ?? {}),
      ...(entry.optionalDependencies ?? {}),
    };
    for (const childDep of Object.keys(allDeps)) {
      stack.push({ fromPath: pkgPath, depName: childDep });
    }
  }

  const sortedPaths = [...visitedPaths].sort();
  const packagesOut = {
    '': {
      name: workerPkg.name,
      version: workerPkg.version,
      dependencies: workerPkg.dependencies,
      engines: workerPkg.engines,
    },
  };

  for (const pkgPath of sortedPaths) {
    const entry = { ...rootPackages[pkgPath] };
    delete entry.dev;
    delete entry.devOptional;
    packagesOut[pkgPath] = entry;
  }

  return {
    name: workerPkg.name,
    version: workerPkg.version,
    lockfileVersion: rootLock.lockfileVersion ?? 3,
    requires: true,
    packages: packagesOut,
  };
}

export async function buildInngestWorker() {
  await mkdir(outDir, { recursive: true });

  const result = await esbuild.build({
    entryPoints: [entryPoint],
    outfile: outFile,
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'esm',
    packages: 'external',
    sourcemap: true,
    metafile: true,
    tsconfig: join(repoRoot, 'tsconfig.json'),
    alias: {
      '@': repoRoot,
    },
    logLevel: 'silent',
  });

  const [bundledCode, workerPkgRaw, rootLockRaw] = await Promise.all([
    readFile(outFile, 'utf8'),
    readFile(join(workerDir, 'package.json'), 'utf8'),
    readFile(join(repoRoot, 'package-lock.json'), 'utf8'),
  ]);
  const workerPkg = JSON.parse(workerPkgRaw);
  const rootLock = JSON.parse(rootLockRaw);
  const declaredDeps = new Set(Object.keys(workerPkg.dependencies ?? {}));

  const importRegex = /(?:from|import)\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  const externalPackages = new Set();
  const unresolvedInternal = [];

  for (const match of bundledCode.matchAll(importRegex)) {
    const specifier = match[1] ?? match[2];
    if (!specifier) continue;
    if (specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('@/')) {
      unresolvedInternal.push(specifier);
      continue;
    }
    if (BUILTIN_SET.has(specifier) || specifier.startsWith('node:')) {
      continue;
    }
    externalPackages.add(packageNameFromSpecifier(specifier));
  }

  if (unresolvedInternal.length > 0) {
    throw new Error(
      `[inngest-worker/build] Unresolved internal or alias imports in bundle: ${unresolvedInternal.join(', ')}`,
    );
  }

  const missingDeps = [...externalPackages].filter((pkg) => !declaredDeps.has(pkg)).sort();
  if (missingDeps.length > 0) {
    throw new Error(
      `[inngest-worker/build] Compiled bundle imports undeclared runtime packages: ${missingDeps.join(', ')}`,
    );
  }

  const workerLock = buildWorkerLockfile(rootLock, workerPkg);
  await writeFile(join(workerDir, 'package-lock.json'), `${JSON.stringify(workerLock, null, 2)}\n`);

  const metaPath = join(outDir, 'meta.json');
  await writeFile(
    metaPath,
    JSON.stringify(
      {
        builtAt: new Date().toISOString(),
        bundleBytes: Buffer.byteLength(bundledCode, 'utf8'),
        externalPackages: [...externalPackages].sort(),
        lockfilePackages: Object.keys(workerLock.packages).length - 1,
        inputCount: Object.keys(result.metafile?.inputs ?? {}).length,
      },
      null,
      2,
    ),
  );

  return {
    outFile,
    bundleBytes: Buffer.byteLength(bundledCode, 'utf8'),
    externalPackages: [...externalPackages].sort(),
    lockfilePackages: Object.keys(workerLock.packages).length - 1,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildInngestWorker()
    .then(({ outFile: built, bundleBytes, externalPackages, lockfilePackages }) => {
      console.log(
        `[inngest-worker/build] compiled ${built} (${(bundleBytes / 1024).toFixed(1)} KB, ${externalPackages.length} direct packages, ${lockfilePackages} locked packages)`,
      );
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
