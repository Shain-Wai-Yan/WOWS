import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyBotAuth } from './auth.ts';

const MAX_BODY_BYTES = 256 * 1024;
class BodyError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const cleanup = () => {
      clearTimeout(timer);
      req.off('data', onData); req.off('end', onEnd); req.off('aborted', onAbort); req.off('error', onError);
    };
    const fail = (error: Error) => { cleanup(); req.resume(); reject(error); };
    const onData = (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) fail(new BodyError(413, 'Telemetry payload too large'));
      else chunks.push(chunk);
    };
    const onEnd = () => { cleanup(); resolve(Buffer.concat(chunks).toString('utf8')); };
    const onAbort = () => fail(new BodyError(400, 'Request aborted'));
    const onError = () => fail(new BodyError(400, 'Invalid request body'));
    const timer = setTimeout(() => fail(new BodyError(408, 'Telemetry request body timed out')), 5000);
    req.on('data', onData); req.once('end', onEnd); req.once('aborted', onAbort); req.once('error', onError);
  });
}

/** Direct HTTP ingestion: never dispatches through Inngest or Vercel. */
export async function handleTelemetry(req: IncomingMessage, res: ServerResponse, secret?: string, backend: 'mongo' | 'redis' = 'mongo'): Promise<void> {
  const send = (status: number, error: string) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Connection: 'close', ...(status === 405 ? { Allow: 'POST' } : {}) });
    res.end(JSON.stringify({ error })); req.resume();
  };
  if (req.method !== 'POST') { send(405, 'Method not allowed'); return; }
  const headers = new Headers();
  if (req.headers.authorization) headers.set('authorization', req.headers.authorization);
  if (!verifyBotAuth({ headers }, secret)) { send(401, 'Unauthorized: Invalid or missing Bearer token'); return; }
  const length = req.headers['content-length'];
  if (length && Number(length) > MAX_BODY_BYTES) { send(413, 'Telemetry payload too large'); return; }
  try {
    const body = await readBody(req);
    const telemetry = await import('./telemetry.ts');
    const request = new Request('http://worker/api/webhooks/bot/telemetry', { method: 'POST', headers, body });
    const response = backend === 'redis'
      ? await telemetry.ingestBotTelemetry(request, backend)
      : await telemetry.postBotTelemetry(request);
    res.writeHead(response.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(await response.text());
  } catch (error) {
    if (error instanceof BodyError) send(error.status, error.message);
    else { console.error('[telemetry] request failed'); send(500, 'Internal server error'); }
  }
}
