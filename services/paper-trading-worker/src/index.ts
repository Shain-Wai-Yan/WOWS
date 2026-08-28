import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { connectToDatabase } from '../../../database/mongoose.ts';
// @ts-ignore: IDE TS Server may not respect allowImportingTsExtensions in nested projects
import { startWorkerLoop } from './worker-loop.ts';
// @ts-ignore: IDE TS Server may not respect allowImportingTsExtensions in nested projects
import { startSessionWatcher } from './session-watcher.ts';
import { runWelcomeEmail } from '../../../lib/background/welcome-email.ts';
import { timingSafeEqual } from 'node:crypto';

const PORT = parseInt(process.env.PORT || '8787', 10);
const WEBHOOK_SECRET = process.env.PAPER_WORKER_WEBHOOK_SECRET || '';
const MAX_WEBHOOK_BODY_BYTES = 32 * 1024;

function validWebhookSecret(value: string | undefined): boolean {
    if (!WEBHOOK_SECRET || !value) return false;
    const provided = Buffer.from(value);
    const expected = Buffer.from(WEBHOOK_SECRET);
    return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function handleRequest(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);

    if (req.method === 'GET' && url.pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', time: new Date().toISOString() }));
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

            } catch (e) {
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
    startSessionWatcher();

    const server = createServer(handleRequest);
    
    server.listen(PORT, '0.0.0.0', () => {
        console.log(`[worker] listening on port ${PORT}`);
    });

    process.on('SIGTERM', () => {
        console.log('[worker] SIGTERM received, shutting down gracefully');
        server.close(() => process.exit(0));
    });
}

main().catch(e => {
    console.error('Fatal startup error', e);
    process.exit(1);
});
