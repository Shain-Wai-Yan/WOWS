import { createServer, request as httpRequest } from 'node:http';
import { once } from 'node:events';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { handleTelemetry } from '../services/inngest-worker/src/telemetry.ts';

const post = vi.hoisted(() => vi.fn());
vi.mock('../lib/bot-trading/telemetry.ts', () => ({ postBotTelemetry: post }));
const server = createServer((req, res) => { void handleTelemetry(req, res, 'test-key'); });
let base: string;
beforeAll(async () => {
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const address = server.address(); if (!address || typeof address === 'string') throw new Error('No test address');
  base = `http://127.0.0.1:${address.port}`;
});
afterAll(async () => { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); });
beforeEach(() => { post.mockReset(); post.mockResolvedValue(Response.json({ success: true, serverTime: 123 })); });

it('rejects unauthorized bodies before loading/persisting telemetry', async () => {
  const response = await fetch(base, { method: 'POST', body: '{}' });
  expect(response.status).toBe(401); expect(post).not.toHaveBeenCalled();
});
it('allows only POST, returns the shared response, and prevents response caching', async () => {
  expect((await fetch(base)).status).toBe(405);
  const response = await fetch(base, { method: 'POST', headers: { authorization: 'Bearer test-key' }, body: '{"botId":"bot-a"}' });
  expect(response.status).toBe(200); expect(await response.json()).toEqual({ success: true, serverTime: 123 });
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await (post.mock.calls[0][0] as Request).json()).toEqual({ botId: 'bot-a' });
});
it('preserves the shared maintenance response', async () => {
  post.mockResolvedValue(Response.json({ error: 'Backup maintenance' }, { status: 503 }));
  const response = await fetch(base, { method: 'POST', headers: { authorization: 'Bearer test-key' }, body: '{}' });
  expect(response.status).toBe(503); expect(await response.json()).toEqual({ error: 'Backup maintenance' });
});
it('rejects declared oversized bodies before persistence', async () => {
  const response = await fetch(base, { method: 'POST', headers: { authorization: 'Bearer test-key' }, body: 'x'.repeat(300 * 1024) });
  expect(response.status).toBe(413); expect(post).not.toHaveBeenCalled();
});
it('rejects oversized chunked bodies without buffering the entire request', async () => {
  const status = await new Promise<number>((resolve, reject) => {
    const request = httpRequest(base, { method: 'POST', headers: { authorization: 'Bearer test-key' } }, (response) => {
      response.resume(); response.on('end', () => resolve(response.statusCode!));
    });
    request.on('error', reject); request.write(Buffer.alloc(130 * 1024)); request.write(Buffer.alloc(130 * 1024)); request.end();
  });
  expect(status).toBe(413); expect(post).not.toHaveBeenCalled();
});
