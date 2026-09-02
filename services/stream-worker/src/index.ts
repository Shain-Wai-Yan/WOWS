/**
 * The live-tick fan-out worker.
 *
 * Holds the upstream sockets that a serverless function cannot (Vercel drops
 * long-lived connections) and re-broadcasts ticks to browsers over SSE. SSE
 * rather than a WebSocket because the traffic is strictly one-way and
 * `EventSource` reconnects by itself.
 *
 *   GET /stream?symbols=AAPL,BTCUSDT   → text/event-stream
 *   GET /quote?symbols=AAPL,BTCUSDT    → JSON: last known price per symbol
 *   GET /health                        → JSON: connection + slot accounting
 *
 * Every failure here is designed to be survivable by the client: if this
 * process is unreachable, asleep or out of symbol slots, the charts fall back
 * to the 60-second poll they used before it existed.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';

import { routeSymbol } from '../../../lib/stream/symbols.ts';
import { SymbolRegistry } from './registry.ts';
import { UpstreamPool, type Tick } from './upstream.ts';
import { QuoteCache } from './quote-cache.ts';
import { groupTicksByClient } from './batch.ts';
import { ConnectionLimiter, clientKey } from './limits.ts';
import { isValidStreamToken } from './access.ts';
import { PrometheusDocument } from '../../../lib/observability/prometheus.ts';

const PORT = Number(process.env.PORT ?? 8787);
const API_KEYS = (process.env.FINNHUB_STREAM_KEYS ?? '')
  .split(',')
  .map((k) => k.trim())
  .filter(Boolean);
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const STREAM_TOKEN_SECRET = process.env.STREAM_WORKER_TOKEN_SECRET ?? '';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const METRICS_TOKEN = process.env.OBSERVABILITY_METRICS_TOKEN ?? '';

function validMetricsToken(value: string | undefined): boolean {
  if (!METRICS_TOKEN) return !IS_PRODUCTION;
  if (!value?.startsWith('Bearer ')) return false;
  const supplied = Buffer.from(value.slice('Bearer '.length));
  const expected = Buffer.from(METRICS_TOKEN);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

/** Cap per connection, so one client cannot claim every symbol slot in the pool. */
const MAX_SYMBOLS_PER_CLIENT = 25;
/**
 * Ceiling on concurrent SSE connections, and on connections from one caller.
 *
 * The per-connection symbol cap above bounds what a single stream can hold; it
 * does nothing about opening a hundred streams. These bound the process's own
 * sockets and memory, and stop one caller quietly occupying every symbol slot
 * the pool has. Both are far above what this app's real traffic looks like.
 */
const MAX_CLIENTS = 200;
const MAX_CLIENTS_PER_CALLER = 10;
/**
 * How much unsent SSE data may pile up on one socket before it is dropped.
 *
 * A client that stops reading — a suspended laptop, a dead mobile connection
 * the OS has not torn down yet — keeps accepting writes into the kernel and
 * userland buffers, and at 4 frames a second that grows without limit. Ticks
 * are worthless by the time such a client returns anyway (the poll reconciles
 * on reconnect), so dropping it is both cheaper and more correct than holding
 * megabytes of stale prices for a socket nobody is reading.
 */
const MAX_BUFFERED_BYTES = 1_000_000;
/** Cap per /quote request — generous, since one call is meant to cover a whole cron sweep. */
const MAX_SYMBOLS_PER_QUOTE_REQUEST = 100;
/**
 * How old a cached tick may be and still be served from /quote.
 *
 * Wide enough that a symbol nobody has traded in the last few seconds (most
 * symbols, most of the time) still answers from cache rather than forcing a
 * miss; tight enough that a stale price is never handed to code that fills
 * orders. 30s against a resolution measured in whole seconds for a human
 * reading a chart is a very different bar than 30s for an execution price —
 * this cutoff is deliberately conservative for the latter.
 */
const QUOTE_MAX_AGE_MS = 30_000;
/**
 * Comment frames keep intermediaries from closing an idle stream. On Render's
 * free tier they double as the inbound traffic that stops the service being
 * spun down while someone is actually watching a chart.
 */
const HEARTBEAT_MS = 15_000;
/**
 * Ticks are coalesced into one frame per *client* per flush, carrying every
 * symbol that client watches, rather than forwarded individually or even one
 * frame per symbol.
 *
 * Measured: BTCUSDT alone arrives at ~13 trades/second, and a busy watchlist
 * multiplies that across many symbols at once on the same connection. One
 * physical write per symbol per flush — the original design, fine for a
 * single chart — turns into dozens of writes and dispatches per client per
 * flush once a client is watching a whole watchlist; batching them into one
 * frame keeps that cost flat regardless of how many symbols a client holds.
 *
 * The cost is intermediate prices inside the window, which can in principle
 * clip a very brief high or low from a candle's wick. That is acceptable here:
 * the feed is a single venue carrying a few percent of volume, so its extremes
 * are not authoritative anyway, and the 60-second poll overwrites OHLC with
 * Yahoo's consolidated figures regardless.
 */
const FLUSH_MS = 250;

interface Client {
  id: string;
  res: ServerResponse;
  /** Upstream symbols this client subscribed to, for teardown. */
  symbols: { symbol: string; feed: 'finnhub' | 'binance' }[];
  heartbeat: ReturnType<typeof setInterval>;
  /** Which caller this connection is counted against, for release. */
  limiterKey: string | null;
}

const registry = new SymbolRegistry();
const clients = new Map<string, Client>();
const limiter = new ConnectionLimiter(MAX_CLIENTS, MAX_CLIENTS_PER_CALLER);

/** Newest tick per symbol awaiting the next flush, to browsers over SSE. */
const pending = new Map<string, Tick>();
/** Newest tick per symbol full stop — the server-side fast-price-lookup cache. See /quote below. */
const quoteCache = new QuoteCache();

const pool = new UpstreamPool(API_KEYS, (tick: Tick) => {
  // Recorded unconditionally, unlike `pending` below: the quote cache exists to
  // answer "what did we last see for this symbol" for a little while even past
  // the moment the last SSE watcher left, not only while one is actively open.
  quoteCache.record(tick);

  // Drop from the SSE flush buffer rather than queue when nobody is watching
  // over SSE right now: a symbol can still be arriving from upstream for the
  // moment between the last client leaving and the unsubscribe taking effect.
  if (registry.watchersOf(tick.symbol).length === 0) return;
  pending.set(tick.symbol, tick);
});

function flush(): void {
  if (pending.size === 0) return;

  const byClient = groupTicksByClient(pending, (symbol) => registry.watchersOf(symbol));

  for (const [clientId, ticks] of byClient) {
    const client = clients.get(clientId);
    if (!client) continue; // torn down between the loop above and here
    // A socket can die between event-loop turns, before its 'close' has been
    // delivered and teardown has run. Writing to it then would raise on the
    // response stream rather than return an error, so check before writing.
    if (client.res.destroyed || client.res.writableEnded) continue;

    // A socket that has stopped draining is not coming back in any useful
    // sense — a suspended laptop, a dead mobile link the OS has not reaped.
    // Destroying it fires 'close', which runs the normal teardown and frees
    // both its symbol slots and its limiter budget. The client's own
    // EventSource reconnects when it is genuinely back, and its first poll
    // reconciles whatever it missed, so nothing is lost by cutting it here.
    if (client.res.writableLength > MAX_BUFFERED_BYTES) {
      console.warn(`[worker] dropping client ${client.id}: ${client.res.writableLength} bytes unsent`);
      client.res.destroy();
      continue;
    }

    // `write` returning false only means the kernel buffer is full; SSE frames
    // are tiny and the socket drains on its own, so there is nothing to handle.
    client.res.write(`event: ticks\ndata: ${JSON.stringify(ticks)}\n\n`);
  }
  pending.clear();
}

const flushTimer = setInterval(flush, FLUSH_MS);

// ── CORS ─────────────────────────────────────────────────────────────────────

/**
 * An empty ALLOWED_ORIGINS means "any", which is the right default for local
 * development and harmless in production for a read-only, unauthenticated feed
 * carrying public market data.
 */
function corsHeaders(origin: string | undefined): Record<string, string> {
  if (ALLOWED_ORIGINS.length === 0) {
    return IS_PRODUCTION ? {} : { 'Access-Control-Allow-Origin': '*' };
  }
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    return { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
  }
  return {};
}

// ── /stream ──────────────────────────────────────────────────────────────────

function handleStream(req: IncomingMessage, res: ServerResponse, url: URL): void {
  const origin = req.headers.origin;
  if (IS_PRODUCTION && (ALLOWED_ORIGINS.length === 0 || !origin || !ALLOWED_ORIGINS.includes(origin))) {
    res.writeHead(403);
    res.end('Origin not allowed');
    return;
  }
  const token = url.searchParams.get('access_token') ?? undefined;
  if (IS_PRODUCTION && !isValidStreamToken(token, STREAM_TOKEN_SECRET)) {
    res.writeHead(401);
    res.end('Unauthorized');
    return;
  }

  // Refused before any symbol is acquired, so a rejected caller never briefly
  // holds pool slots. 503 rather than 429: this is the worker being at
  // capacity, not the caller being individually rate-limited, and the client
  // treats any non-2xx the same way — stay on the 60s poll and retry later.
  const limiterKey = clientKey(req.headers['x-forwarded-for']);
  if (!limiter.tryAcquire(limiterKey)) {
    res.writeHead(503, { 'Retry-After': '30', ...corsHeaders(req.headers.origin) });
    res.end();
    return;
  }

  const requested = (url.searchParams.get('symbols') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_SYMBOLS_PER_CLIENT);

  const id = randomUUID();
  const accepted: string[] = [];
  const rejected: string[] = [];
  const unsupported: string[] = [];
  const subscribed: Client['symbols'] = [];

  for (const raw of requested) {
    // Idempotent: the client already sends upstream spellings, and re-routing
    // one is a no-op. Doing it here anyway means the worker never trusts input.
    const route = routeSymbol(raw);
    if (route.feed === 'none') {
      unsupported.push(raw);
      continue;
    }

    const isFirstWatcher = registry.acquire(route.upstream, id);
    if (isFirstWatcher && !pool.subscribe(route.upstream, route.feed)) {
      // Pool is full. Give the slot back so it is not held by a symbol that is
      // not actually streaming.
      registry.release(route.upstream, id);
      rejected.push(route.upstream);
      continue;
    }

    subscribed.push({ symbol: route.upstream, feed: route.feed });
    accepted.push(route.upstream);
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    // Defeats proxy buffering, which would otherwise batch ticks into bursts.
    'X-Accel-Buffering': 'no',
    ...corsHeaders(req.headers.origin),
  });

  // Tells the client what it actually got, so it can label the chart honestly
  // rather than waiting indefinitely for ticks that are never coming.
  res.write(`event: ready\ndata: ${JSON.stringify({ accepted, rejected, unsupported })}\n\n`);

  const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  const client: Client = { id, res, symbols: subscribed, heartbeat, limiterKey };
  clients.set(id, client);

  const teardown = () => {
    if (!clients.delete(id)) return; // already torn down
    limiter.release(limiterKey);
    clearInterval(heartbeat);
    const orphaned = new Set(registry.releaseClient(id));
    for (const { symbol, feed } of subscribed) {
      if (orphaned.has(symbol)) pool.unsubscribe(symbol, feed);
    }
  };

  req.on('close', teardown);
  req.on('error', teardown);
  // Without a listener here an error on the response stream — a client
  // vanishing mid-write, a proxy resetting the connection — is an unhandled
  // 'error' event, which takes the whole worker down and with it every other
  // client's feed. One dead socket must only ever cost its own subscription.
  res.on('error', teardown);
}

// ── /quote ───────────────────────────────────────────────────────────────────

/**
 * The server-side fast path: "what's the last price we saw for this symbol,"
 * answered from memory with no upstream call. Consumed by lib/paper-trading/
 * pricing.ts as a fast-path ahead of its Yahoo fallback — never a replacement
 * for it. A symbol this worker isn't currently streaming, or hasn't ticked
 * recently enough, is simply absent from the response; the caller reads that
 * exactly like a cache miss and falls through to Yahoo, same as it always has.
 *
 * Keyed in the response by the caller's *original* spelling, not the upstream
 * one — `BTCUSD`, `BTC-USD` and `BINANCE:BTCUSDT` all resolve to the same
 * upstream symbol, and the caller should not need to know that to match a
 * response back to the symbol it asked about.
 */
function handleQuote(req: IncomingMessage, res: ServerResponse, url: URL): void {
  const requested = (url.searchParams.get('symbols') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_SYMBOLS_PER_QUOTE_REQUEST);

  const now = Date.now();
  const quotes: Record<string, { price: number; timeMs: number }> = {};

  for (const raw of requested) {
    const route = routeSymbol(raw);
    if (route.feed === 'none') continue;

    const tick = quoteCache.get(route.upstream, now, QUOTE_MAX_AGE_MS);
    if (tick) quotes[raw] = { price: tick.price, timeMs: tick.timeMs };
  }

  res.writeHead(200, { 'Content-Type': 'application/json', ...corsHeaders(req.headers.origin) });
  res.end(JSON.stringify(quotes));
}

// ── server ───────────────────────────────────────────────────────────────────

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      ...corsHeaders(req.headers.origin),
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Max-Age': '86400',
    });
    return res.end();
  }

  if (req.method !== 'GET') {
    res.writeHead(405, corsHeaders(req.headers.origin));
    return res.end();
  }

  if (url.pathname === '/stream') return handleStream(req, res, url);
  if (url.pathname === '/quote') return handleQuote(req, res, url);

  if (url.pathname === '/health') {
    const body = JSON.stringify({
      ok: true,
      keys: API_KEYS.length,
      // Connected sockets, not `registry.clientCount` — the registry only knows
      // about clients that hold at least one symbol, so a client watching
      // nothing streamable would be invisible in exactly the situation where
      // you are looking at this endpoint to find out why.
      clients: clients.size,
      symbols: registry.symbolCount,
      quoteCacheSize: quoteCache.size,
      upstream: pool.health(),
    }, null, 2);
    res.writeHead(200, { 'Content-Type': 'application/json', ...corsHeaders(req.headers.origin) });
    return res.end(body);
  }

  if (url.pathname === '/metrics') {
    if (!validMetricsToken(req.headers.authorization)) {
      res.writeHead(401);
      return res.end('Unauthorized');
    }
    const upstream = pool.health();
    const metrics = new PrometheusDocument();
    metrics.metric('wows_worker_healthy', 'gauge', 'Whether the stream worker process is healthy.', 1, { service: 'stream_worker' });
    metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy and 0 down.', 1, { service: 'live_streaming' });
    metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy and 0 down.', upstream.binance.connected ? 1 : 0, { service: 'binance' });
    metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy and 0 down.', upstream.finnhub.some((item) => item.connected) ? 1 : 0, { service: 'finnhub' });
    metrics.metric('wows_stream_clients', 'gauge', 'Current connected streaming clients.', clients.size, { service: 'stream_worker' });
    metrics.metric('wows_stream_symbols', 'gauge', 'Current distinct streamed symbols.', registry.symbolCount, { service: 'stream_worker' });
    metrics.metric('wows_stream_capacity_slots', 'gauge', 'Equity stream slots by status.', upstream.capacity.equitySlotsTotal, { service: 'stream_worker', status: 'total' });
    metrics.metric('wows_stream_capacity_slots', 'gauge', 'Equity stream slots by status.', upstream.capacity.equitySlotsUsed, { service: 'stream_worker', status: 'used' });
    metrics.metric('wows_stream_capacity_slots', 'gauge', 'Equity stream slots by status.', upstream.capacity.equitySlotsLive, { service: 'stream_worker', status: 'live' });
    metrics.metric('wows_provider_connection_healthy', 'gauge', 'Whether a provider stream is connected.', upstream.binance.connected ? 1 : 0, { provider: 'binance' });
    metrics.metric('wows_provider_connection_healthy', 'gauge', 'Whether a provider stream is connected.', upstream.finnhub.some((item) => item.connected) ? 1 : 0, { provider: 'finnhub' });
    res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
    return res.end(metrics.render());
  }

  res.writeHead(404, corsHeaders(req.headers.origin));
  res.end();
});

if (API_KEYS.length === 0) {
  console.warn('[worker] FINNHUB_STREAM_KEYS is empty — equities will not stream (crypto still will)');
}
if (IS_PRODUCTION && !STREAM_TOKEN_SECRET) {
  console.error('[worker] STREAM_WORKER_TOKEN_SECRET is required in production');
}

// Without this a failure to bind emits an unhandled 'error' and the process
// dies on a raw stack trace. On a hosting platform that surfaces as an opaque
// crash loop, so fail loudly but legibly instead.
server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[worker] port ${PORT} is already in use — is another worker running?`);
  } else {
    console.error(`[worker] server error: ${err.message}`);
  }
  process.exit(1);
});

pool.start();
server.listen(PORT, () => {
  console.log(`[worker] listening on :${PORT} with ${API_KEYS.length} Finnhub key(s)`);
});

function shutdown() {
  console.log('[worker] shutting down');
  clearInterval(flushTimer);
  for (const client of clients.values()) {
    clearInterval(client.heartbeat);
    client.res.end();
  }
  clients.clear();
  pool.stop();
  server.close(() => process.exit(0));
  // Don't let a wedged socket hold the process open past the platform's grace period.
  setTimeout(() => process.exit(0), 5_000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
