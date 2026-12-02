import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { verifyBotAuth } from '../lib/bot-trading/auth.ts';
import { telemetryIngestEnabled } from '../lib/bot-trading/telemetry-policy.ts';

const db = vi.hoisted(() => ({ connect: vi.fn(), heartbeat: vi.fn(), events: vi.fn(), bulk: vi.fn(), permit: vi.fn(), redisSet: vi.fn() }));
vi.mock('../database/mongoose.ts', () => ({ connectToDatabase: db.connect }));
vi.mock('../database/models/botTelemetry.model.ts', () => ({ BotHeartbeatModel: { findOneAndUpdate: db.heartbeat }, BotEventLogModel: { insertMany: db.events, bulkWrite: db.bulk } }));
vi.mock('../lib/redis/client.ts', () => ({ getRedis: () => ({ set: db.redisSet }) }));
vi.mock('../database/backup-gate.ts', () => ({
  withWritePermit: db.permit, BACKUP_MAINTENANCE_MESSAGE: 'Backup maintenance',
  isBackupWriteBlockedError: (e: { code?: string }) => e?.code === 'BACKUP_MAINTENANCE',
}));

beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv('BOT_API_KEY', 'test-key'); vi.stubEnv('BOT_REGISTERED_IDS', 'bot-a');
  db.permit.mockImplementation(async (_operation, action) => action());
  db.heartbeat.mockResolvedValue({}); db.events.mockResolvedValue([]); db.connect.mockResolvedValue({});
});
afterEach(() => vi.unstubAllEnvs());
const request = (body: unknown, token = 'test-key') => new Request('http://test/telemetry', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

it('rejects missing/wrong authentication without database or backup calls', async () => {
  const { postBotTelemetry } = await import('../lib/bot-trading/telemetry.ts');
  expect((await postBotTelemetry(request({}, 'wrong'))).status).toBe(401);
  expect(verifyBotAuth(new Request('http://test'))).toBe(false);
  expect(verifyBotAuth(request({}, 'test-key'))).toBe(true);
  expect(db.connect).not.toHaveBeenCalled(); expect(db.permit).not.toHaveBeenCalled();
});
it('rejects malformed payloads and unregistered bots before persistence', async () => {
  const { postBotTelemetry } = await import('../lib/bot-trading/telemetry.ts');
  for (const body of [null, [], {}, { botId: 'bot-a', status: 'invalid' }]) expect((await postBotTelemetry(request(body))).status).toBe(400);
  expect((await postBotTelemetry(request({ botId: 'other-bot', status: 'running' }))).status).toBe(403);
  expect(db.connect).not.toHaveBeenCalled();
});
it('preserves the heartbeat/event contract and bounded event ingestion', async () => {
  const { postBotTelemetry } = await import('../lib/bot-trading/telemetry.ts');
  const response = await postBotTelemetry(request({ botId: 'bot-a', status: 'running', activePairs: ['BTC/USDT', null], events: Array.from({ length: 60 }, () => ({ message: 'x'.repeat(600), eventType: 'guard_blocked', level: 'warning' })) }));
  expect(response.status).toBe(200); expect(await response.json()).toEqual({ success: true, serverTime: expect.any(Number) });
  expect(db.permit).toHaveBeenCalledWith('bot.telemetry', expect.any(Function));
  expect(db.heartbeat.mock.calls[0][1].$set.activePairs).toEqual(['BTC/USDT']);
  expect(db.events.mock.calls[0][0]).toHaveLength(50);
  expect(db.events.mock.calls[0][0][0].message).toHaveLength(500);
});
it('preserves maintenance 503 and general failure 500 responses', async () => {
  const { postBotTelemetry } = await import('../lib/bot-trading/telemetry.ts');
  db.permit.mockRejectedValue({ code: 'BACKUP_MAINTENANCE' });
  expect((await postBotTelemetry(request({ botId: 'bot-a', status: 'running' }))).status).toBe(503);
  db.permit.mockRejectedValue(new Error('Unavailable'));
  expect((await postBotTelemetry(request({ botId: 'bot-a', status: 'running' }))).status).toBe(500);
});
it('writes idle heartbeats only to Redis and upserts retried events under stable IDs', async () => {
  const { ingestBotTelemetry } = await import('../lib/bot-trading/telemetry.ts');
  const heartbeat = { botId: 'bot-a', status: 'running' };
  expect((await ingestBotTelemetry(request(heartbeat), 'redis')).status).toBe(200);
  expect(db.redisSet).toHaveBeenCalledWith('wows:bot:heartbeat:v1:bot-a',
    expect.objectContaining({ lastSeenAt: expect.any(Date) }), { ex: 360 });
  expect(db.connect).not.toHaveBeenCalled();

  const event = { eventId: 'a'.repeat(32), eventType: 'guard_blocked', message: 'limit', level: 'warning' };
  db.bulk.mockRejectedValueOnce(new Error('write acknowledgement lost'));
  expect((await ingestBotTelemetry(request({ ...heartbeat, events: [event] }), 'redis')).status).toBe(500);
  expect((await ingestBotTelemetry(request({ ...heartbeat, events: [event] }), 'redis')).status).toBe(200);
  const [first, second] = db.bulk.mock.calls.map(([operations]) => operations[0].updateOne);
  expect(first.filter).toEqual(second.filter);
  expect(first.upsert).toBe(true);
  expect(db.permit).toHaveBeenCalledWith('bot.telemetry.events', expect.any(Function));
});
it('requires explicit Cloud Run approval and secrets before enabling ingress', () => {
  expect(telemetryIngestEnabled({})).toBe(false);
  const valid = { TELEMETRY_INGEST_ENABLED: 'true', TELEMETRY_BUDGET_APPROVED: 'true', K_SERVICE: 'worker', BOT_API_KEY: 'key', MONGODB_URI: 'configured', BOT_REGISTERED_ID: 'bot-a', BACKUP_GATE_ENABLED: 'true' };
  expect(telemetryIngestEnabled(valid)).toBe(true);
  expect(() => telemetryIngestEnabled({ ...valid, VERCEL: '1' })).toThrow();
  expect(() => telemetryIngestEnabled({ ...valid, BOT_API_KEY: '' })).toThrow();
  expect(() => telemetryIngestEnabled({ ...valid, TELEMETRY_BUDGET_APPROVED: '' })).toThrow();
  expect(() => telemetryIngestEnabled({ ...valid, BACKUP_GATE_ENABLED: 'false' })).toThrow();
});
