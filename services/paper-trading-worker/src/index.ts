import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { connectToDatabase } from '../../../database/mongoose.ts';
import { getWorkerLoopHealth, getWorkerLoopMetrics, startWorkerLoop } from './worker-loop.ts';
import { startSessionWatcher } from './session-watcher.ts';
import { runWelcomeEmail } from '../../../lib/background/welcome-email.ts';
import { timingSafeEqual } from 'node:crypto';
import { PrometheusDocument } from '../../../lib/observability/prometheus.ts';
import { collectProductMetrics } from '../../../lib/observability/product-metrics.ts';
import { PrometheusSnapshotCache } from '../../../lib/observability/snapshot-cache.ts';
import { handleTelemetry } from '../../../lib/bot-trading/telemetry-http.ts';
import { paperTelemetryIngestEnabled } from '../../../lib/bot-trading/telemetry-policy.ts';

const PORT = parseInt(process.env.PORT || '8787', 10);
const WEBHOOK_SECRET = process.env.PAPER_WORKER_WEBHOOK_SECRET || '';
const MAX_WEBHOOK_BODY_BYTES = 32 * 1024;
const METRICS_TOKEN = process.env.OBSERVABILITY_METRICS_TOKEN || '';
const EMBEDDED_OBSERVABILITY = /^(1|true|yes)$/i.test(process.env.OBSERVABILITY_EMBEDDED_ENABLED || '');
const TELEMETRY_ENABLED = paperTelemetryIngestEnabled();
const OBSERVABILITY_SCRAPE_INTERVAL_MS = Math.max(15_000, Number(process.env.OBSERVABILITY_SCRAPE_INTERVAL_MS || 60_000));
const productMetrics = new PrometheusSnapshotCache(collectProductMetrics, OBSERVABILITY_SCRAPE_INTERVAL_MS);

function validWebhookSecret(value: string | undefined): boolean {
    if (!WEBHOOK_SECRET || !value) return false;
    const provided = Buffer.from(value);
    const expected = Buffer.from(WEBHOOK_SECRET);
    return provided.length === expected.length && timingSafeEqual(provided, expected);
}

function validMetricsToken(value: string | undefined): boolean {
    if (!METRICS_TOKEN) return process.env.NODE_ENV !== 'production';
    if (!value?.startsWith('Bearer ')) return false;
    const provided = Buffer.from(value.slice('Bearer '.length));
    const expected = Buffer.from(METRICS_TOKEN);
    return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function handleRequest(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);

    if (TELEMETRY_ENABLED && url.pathname === '/api/webhooks/bot/telemetry') {
        await handleTelemetry(req, res, process.env.BOT_API_KEY, 'redis');
        return;
    }

    if (req.method === 'GET' && url.pathname === '/health/live') {
        // Liveness must answer one question only: is the HTTP process alive?
        // A slow upstream quote request is not a reason to restart it.
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', time: new Date().toISOString() }));
        return;
    }

    if (req.method === 'GET' && url.pathname === '/health') {
        const worker = getWorkerLoopHealth();
        // Readiness/diagnostics: this intentionally reports loop freshness.
        // Container liveness uses /health/live so a slow upstream request does
        // not cause Northflank to kill and restart a live worker.
        res.writeHead(worker.healthy ? 200 : 503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: worker.healthy ? 'ok' : 'degraded', time: new Date().toISOString(), worker }));
        return;
    }

    if (req.method === 'GET' && url.pathname === '/metrics') {
        if (!validMetricsToken(req.headers.authorization)) {
            res.writeHead(401);
            res.end('Unauthorized');
            return;
        }
        const health = getWorkerLoopHealth();
        const workerMetrics = getWorkerLoopMetrics();
        const metrics = new PrometheusDocument();
        metrics.metric('wows_worker_healthy', 'gauge', 'Whether the worker loop is healthy.', health.healthy ? 1 : 0, { service: 'paper_worker' });
        metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy and 0 down.', health.healthy ? 1 : 0, { service: 'paper_trading' });
        metrics.metric('wows_service_health', 'gauge', 'Service health: 1 healthy and 0 down.', health.healthy ? 1 : 0, { service: 'alerts' });
        metrics.metric('wows_worker_iterations_total', 'counter', 'Completed worker loop iterations.', workerMetrics.totalLoopRuns, { service: 'paper_worker', outcome: 'success' });
        metrics.metric('wows_worker_iterations_total', 'counter', 'Completed worker loop iterations.', workerMetrics.totalLoopErrors, { service: 'paper_worker', outcome: 'failure' });
        metrics.metric('wows_worker_accounts_processed_total', 'counter', 'Accounts processed by the paper worker.', workerMetrics.totalAccountsProcessed, { service: 'paper_worker' });
        metrics.metric('wows_worker_loop_last_duration_seconds', 'gauge', 'Most recent paper worker loop duration.', workerMetrics.lastLoopDurationSeconds, { service: 'paper_worker' });
        metrics.histogram('wows_worker_loop_duration_seconds', 'Paper worker loop duration distribution.', workerMetrics.loopDurationBuckets, workerMetrics.totalLoopDurationSeconds, workerMetrics.totalLoopDurationCount, { service: 'paper_worker' });
        metrics.metric('wows_worker_alert_sweeps_total', 'counter', 'Alert sweeps by outcome.', workerMetrics.totalAlertRuns, { service: 'paper_worker', outcome: 'success' });
        metrics.metric('wows_worker_alert_sweeps_total', 'counter', 'Alert sweeps by outcome.', workerMetrics.totalAlertErrors, { service: 'paper_worker', outcome: 'failure' });
        metrics.metric('wows_worker_email_queue_runs_total', 'counter', 'Email queue drain cycles by outcome.', workerMetrics.emailQueue.totalRuns - workerMetrics.emailQueue.totalErrors, { service: 'paper_worker', outcome: 'success' });
        metrics.metric('wows_worker_email_queue_runs_total', 'counter', 'Email queue drain cycles by outcome.', workerMetrics.emailQueue.totalErrors, { service: 'paper_worker', outcome: 'failure' });
        metrics.metric('wows_worker_email_queue_messages_total', 'counter', 'Email queue messages processed by outcome.', workerMetrics.emailQueue.totalAttempted, { service: 'paper_worker', outcome: 'attempted' });
        metrics.metric('wows_worker_email_queue_messages_total', 'counter', 'Email queue messages processed by outcome.', workerMetrics.emailQueue.totalSent, { service: 'paper_worker', outcome: 'sent' });
        res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
        res.end(metrics.render());
        return;
    }

    if (req.method === 'GET' && url.pathname === '/metrics/product') {
        if (!EMBEDDED_OBSERVABILITY) {
            res.writeHead(404);
            res.end('Not found');
            return;
        }
        if (!validMetricsToken(req.headers.authorization)) {
            res.writeHead(401);
            res.end('Unauthorized');
            return;
        }
        const metrics = await productMetrics.snapshot();
        res.writeHead(metrics ? 200 : 503, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
        res.end(metrics || '# product metrics snapshot is not available\n');
        return;
    }

    if (req.method === 'POST' && url.pathname === '/trigger/signup') {
        if (!validWebhookSecret(req.headers['x-paper-worker-secret'] as string | undefined)) {
            res.writeHead(401);
            res.end(JSON.stringify({ error: 'Unauthorized' }));
            return;
        }
        let body = '';
        let bodyBytes = 0;
        let tooLarge = false;
        req.on('data', chunk => {
            bodyBytes += Buffer.byteLength(chunk);
            if (bodyBytes > MAX_WEBHOOK_BODY_BYTES) {
                tooLarge = true;
                if (!res.writableEnded) {
                    res.writeHead(413);
                    res.end('Request too large');
                }
                req.destroy();
                return;
            }
            body += chunk;
        });
        req.on('end', async () => {
            try {
                if (tooLarge) return;
                const data = JSON.parse(body);
                const { email, name, country, investmentGoals, riskTolerance, preferredIndustry } = data;
                
                if (typeof email !== 'string' || typeof name !== 'string' || !email.trim() || !name.trim()) {
                    res.writeHead(400);
                    res.end(JSON.stringify({ error: 'Missing required fields' }));
                    return;
                }

                res.writeHead(202, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ queued: true }));

                // Detached promise so we don't hold the HTTP connection open while Gemini generates
                runWelcomeEmail(email, name, country, investmentGoals, riskTolerance, preferredIndustry)
                    .catch(e => console.error('[signup-email] failed', e));

    } catch {
                if (!res.writableEnded) {
                    res.writeHead(400);
                    res.end('Invalid request');
                }
            }
        });
        return;
    }

    res.writeHead(404);
    res.end('Not found');
}

async function main() {
    console.log('[worker] connecting to database...');
    await connectToDatabase();
    
    console.log('[worker] starting background loops...');
    startWorkerLoop();
    await startSessionWatcher();

    const server = createServer(handleRequest);
    
    server.listen(PORT, '0.0.0.0', () => {
        console.log(`[worker] listening on port ${PORT}`);
    });

    if (EMBEDDED_OBSERVABILITY) {
        productMetrics.start();
        console.log('[observability] authoritative product exporter enabled at /metrics/product');
    }

    process.on('SIGTERM', () => {
        console.log('[worker] SIGTERM received, shutting down gracefully');
        productMetrics.stop();
        server.close(() => process.exit(0));
    });
}

main().catch(e => {
    console.error('Fatal startup error', e);
    process.exit(1);
});
