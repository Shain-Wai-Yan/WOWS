import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { connectToDatabase } from '../../../database/mongoose.ts';
// @ts-ignore: IDE TS Server may not respect allowImportingTsExtensions in nested projects
import { startWorkerLoop } from './worker-loop.ts';
// @ts-ignore: IDE TS Server may not respect allowImportingTsExtensions in nested projects
import { startSessionWatcher } from './session-watcher.ts';
import { runWelcomeEmail } from '../../../lib/background/welcome-email.ts';

const PORT = parseInt(process.env.PORT || '8787', 10);

async function handleRequest(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);

    if (req.method === 'GET' && url.pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', time: new Date().toISOString() }));
        return;
    }

    if (req.method === 'POST' && url.pathname === '/trigger/signup') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', async () => {
            try {
                const data = JSON.parse(body);
                const { email, name, country, investmentGoals, riskTolerance, preferredIndustry } = data;
                
                if (!email || !name) {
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
                res.writeHead(500);
                res.end('Internal Server Error');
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
