import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { collectProductMetrics } from '../../../lib/observability/product-metrics.ts';

const PORT = Number(process.env.PORT ?? 8787);
const SCRAPE_INTERVAL_MS = Math.max(15_000, Number(process.env.OBSERVABILITY_SCRAPE_INTERVAL_MS ?? 60_000));
const METRICS_TOKEN = process.env.OBSERVABILITY_METRICS_TOKEN ?? '';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

let lastCollectedAt: Date | null = null;
let lastCollectionErrorAt: Date | null = null;
let lastCollectionSucceeded = false;
let cachedMetrics = '';
let collecting: Promise<void> | null = null;

function authorized(req: IncomingMessage): boolean {
  if (!METRICS_TOKEN) return !IS_PRODUCTION;
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return false;
  const supplied = Buffer.from(header.slice('Bearer '.length));
  const expected = Buffer.from(METRICS_TOKEN);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function collect(): Promise<void> {
  if (collecting) return collecting;
  collecting = (async () => {
    try {
      cachedMetrics = await collectProductMetrics();
      lastCollectedAt = new Date();
      lastCollectionSucceeded = true;
    } catch {
      lastCollectionErrorAt = new Date();
      lastCollectionSucceeded = false;
    } finally {
      collecting = null;
    }
  })();
  return collecting;
}

const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  if (req.method !== 'GET') {
    res.writeHead(405);
    return res.end();
  }
  if (url.pathname === '/health/live') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok' }));
  }
  if (url.pathname === '/health') {
    const fresh = lastCollectedAt !== null && Date.now() - lastCollectedAt.getTime() < SCRAPE_INTERVAL_MS * 3;
    res.writeHead(fresh && lastCollectionSucceeded ? 200 : 503, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({
      status: fresh && lastCollectionSucceeded ? 'ok' : 'degraded',
      lastCollectedAt: lastCollectedAt?.toISOString() ?? null,
      lastCollectionErrorAt: lastCollectionErrorAt?.toISOString() ?? null,
    }));
  }
  if (url.pathname === '/metrics') {
    if (!authorized(req)) {
      res.writeHead(401);
      return res.end('Unauthorized');
    }
    if (!cachedMetrics) await collect();
    res.writeHead(cachedMetrics ? 200 : 503, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
    return res.end(cachedMetrics || '# collector has not produced a snapshot\n');
  }
  res.writeHead(404);
  res.end();
});

await collect();
setInterval(() => { void collect(); }, SCRAPE_INTERVAL_MS).unref();
server.listen(PORT, '0.0.0.0', () => console.log(`[observability] listening on ${PORT}`));
