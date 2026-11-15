import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const next = join(root, 'node_modules/next/dist/bin/next');

test('real Next production cache serves curated/unseen symbols without static-to-dynamic errors or per-user fetches', { timeout: 180_000 }, async () => {
  const cacheDir = join(root, '.cache');
  await mkdir(cacheDir, { recursive: true });
  const dir = await mkdtemp(join(cacheDir, 'stock-cache-smoke-'));
  const upstreamCalls: string[] = [];
  const upstream = createServer((req, res) => {
    upstreamCalls.push(req.url!);
    res.setHeader('Content-Type', 'application/json');
    const type = req.url!.split('/').at(-1);
    res.end(JSON.stringify(type === 'news' ? [] : type === 'profile' ? { name: 'Public Company' } : type === 'metrics' ? { peTTM: 20 } : { price: 100, longName: 'Public Company' }));
  });
  upstream.listen(0, '127.0.0.1'); await once(upstream, 'listening');
  const upstreamAddress = upstream.address(); assert.ok(upstreamAddress && typeof upstreamAddress !== 'string');
  const upstreamUrl = `http://127.0.0.1:${upstreamAddress.port}`;
  let running: ReturnType<typeof spawn> | undefined;
  let output = '';
  const child = (args: string[]) => {
    const process = spawn(globalThis.process.execPath, [next, ...args], { cwd: dir, env: { ...globalThis.process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    process.stdout?.on('data', (data) => { output += data; }); process.stderr?.on('data', (data) => { output += data; });
    return process;
  };
  try {
    await mkdir(join(dir, 'app/stocks/[symbol]'), { recursive: true });
    await writeFile(join(dir, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
    await writeFile(join(dir, 'next.config.mjs'), `export default { outputFileTracingRoot: ${JSON.stringify(root)} };`);
    await writeFile(join(dir, 'postcss.config.mjs'), 'export default { plugins: {} };');
    await writeFile(join(dir, 'app/layout.js'), 'export default function Layout({ children }) { return <html><body>{children}</body></html>; }');
    const providers = join(dir, 'providers.ts');
    await writeFile(providers, `const read = async (symbol, type) => (await fetch(${JSON.stringify(upstreamUrl)} + '/' + encodeURIComponent(symbol) + '/' + type, { cache: 'no-store' })).json();
export const getStockQuote = (symbol) => read(symbol, 'quote');
export const getCompanyProfile = (symbol) => read(symbol, 'profile');
export const getKeyMetrics = (symbol) => read(symbol, 'metrics');
export const getNews = ([symbol]) => read(symbol, 'news');`);
    await build({ entryPoints: [join(root, 'lib/stock-page-data.ts')], outfile: join(dir, 'loader.mjs'), bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent', plugins: [{ name: 'local-providers', setup(builder) {
      builder.onResolve({ filter: /finnhub\.actions\.ts$/ }, () => ({ path: providers }));
    } }] });
    await writeFile(join(dir, 'app/stocks/[symbol]/page.js'), `import { getPublicStockPageData, getPublicStockPageNews } from '../../../loader.mjs';
export const dynamic = 'error'; export const dynamicParams = true; export const revalidate = 300;
export function generateStaticParams() { return [{ symbol: 'AAPL' }, { symbol: 'REL.L' }]; }
export async function generateMetadata({ params }) { const { symbol } = await params; const data = await getPublicStockPageData(symbol); return { title: symbol + ' ' + data.quote?.price }; }
export default async function Page({ params }) { const { symbol } = await params; const data = await getPublicStockPageData(symbol); const news = await getPublicStockPageNews(symbol); return <pre>{JSON.stringify({ symbol, data, news })}</pre>; }`);
    const building = running = child(['build', '--webpack']);
    const [code] = await once(building, 'exit');
    running = undefined;
    assert.equal(code, 0, output.slice(-8000));
    const portProbe = createServer(); portProbe.listen(0, '127.0.0.1'); await once(portProbe, 'listening');
    const address = portProbe.address(); assert.ok(address && typeof address !== 'string');
    await new Promise<void>((resolve) => portProbe.close(() => resolve()));
    running = child(['start', '--hostname', '127.0.0.1', '--port', String(address.port)]);
    const base = `http://127.0.0.1:${address.port}`;
    // Local readiness checks only: no market-data provider is contacted.
    for (let i = 0; i < 100; i++) {
      try { if ((await fetch(`${base}/stocks/AAPL`)).ok) break; } catch { /* Booting. */ }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    for (const symbol of ['AAPL', 'REL.L', 'NEW']) {
      const before = upstreamCalls.length;
      for (const identity of ['alice', 'bob', '']) {
        const response = await fetch(`${base}/stocks/${symbol}`, { headers: identity ? { cookie: `session=${identity}` } : {} });
        assert.equal(response.status, 200, output.slice(-6000));
        const html = await response.text(); assert.match(html, /Public Company/);
        assert.doesNotMatch(html, /Page changed from static to dynamic|DYNAMIC_SERVER_USAGE/);
      }
      // An uncatalogued symbol may render once; repeat visits must hit cached output.
      const after = upstreamCalls.length;
      assert.ok(after - before <= (symbol === 'NEW' ? 4 : 0), JSON.stringify(upstreamCalls));
      const again = await fetch(`${base}/stocks/${symbol}`); assert.equal(again.status, 200);
      assert.equal(upstreamCalls.length, after);
    }
    assert.ok(!upstreamCalls.some((url) => url.startsWith('/REL.L/profile') || url.startsWith('/REL.L/metrics')));
  } finally {
    if (running && running.exitCode === null) { running.kill('SIGTERM'); await once(running, 'exit'); }
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
    await rm(dir, { recursive: true, force: true });
  }
});
