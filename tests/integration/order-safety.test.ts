import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

// Always use a private local replica set. No .env file or existing database
// credentials are read, and every market-data provider is mocked.
vi.mock('server-only', () => ({}));
vi.mock('../../database/mongoose.ts', () => ({ connectToDatabase: async () => mongoose }));
vi.mock('../../lib/actions/finnhub.actions.ts', () => ({
  getStockQuote: async () => ({ price: 100, currency: 'USD' }),
}));
vi.mock('../../lib/paper-trading/pricing.ts', () => ({
  getExecutionPrice: async () => 100,
  getPricesForSymbols: async (items: { symbol: string }[]) => Object.fromEntries(items.map(item => [item.symbol, 100])),
  getQuotesForSymbols: async (items: { symbol: string }[]) => Object.fromEntries(items.map(item => [item.symbol, { price: 100, changePercent: 0 }])),
}));
vi.mock('../../lib/paper-trading/fx.ts', () => ({
  getExchangeRate: async () => 1,
  getExchangeRates: async () => ({ USD: 1 }),
  getExchangeRateQuote: async () => ({
    rate: 1,
    source: 'identity',
    quoteType: 'executable',
    isFallback: false,
    asOf: Date.now(),
  }),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('../../lib/better-auth/session.ts', () => ({ getSessionUserId: async () => 'order-safety-test' }));
vi.mock('../../lib/redis/ai-context-cache.ts', () => ({ invalidateAiContextCache: async () => {} }));
vi.mock('../../lib/observability/store.ts', () => ({ recordActivity: async () => {} }));

import { PaperAccountModel, PaperOrderModel, PaperPositionModel, PaperTradeModel, PaperEquityPointModel } from '../../database/models/paperTrading.model.ts';
import { PaperSubmissionModel } from '../../database/models/paperSubmission.model.ts';
import { PaperWorkModel } from '../../database/models/paperWork.model.ts';
import { placeOrderForUser, resetAccountForUser } from '../../lib/paper-trading/order-engine.ts';
import * as orderEngine from '../../lib/paper-trading/order-engine.ts';
import * as stockProvider from '../../lib/actions/finnhub.actions.ts';
import { placeOrder as placeOrderAction, acknowledgeSimulatedRisk } from '../../lib/actions/paperTrading.actions.ts';
import { beginBackupDrain, freezeBackupGate, releaseBackupGate, recoverExpiredBackupGate, backupDatabases, BACKUP_CONTROL_COLLECTION, BACKUP_CONTROL_ID, withWritePermit } from '../../database/backup-gate.ts';
import type { OrderSubmissionInput } from '../../lib/paper-trading/types.ts';

let replica: MongoMemoryReplSet;
const userId = 'order-safety-test';
const models = [PaperAccountModel, PaperOrderModel, PaperPositionModel, PaperTradeModel, PaperEquityPointModel, PaperSubmissionModel, PaperWorkModel];
const order = (type: OrderSubmissionInput['type'] = 'market'): OrderSubmissionInput => ({
  requestId: randomUUID(), symbol: 'AAPL', assetType: 'stock', side: 'buy', type,
  quantity: 2, ...(type === 'limit' ? { limitPrice: 50 } : type === 'stop' ? { stopPrice: 200 } : {}),
  allowOffHours: true,
});

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    instanceOpts: [{ launchTimeout: 60_000 }],
    binary: { version: '8.2.6', downloadDir: resolve('node_modules/.cache/mongodb-memory-server') },
  });
  await mongoose.connect(replica.getUri('wows_order_safety_test'));
  await Promise.all(models.map(model => model.init()));
}, 180_000);

beforeEach(async () => {
  vi.restoreAllMocks();
  process.env.BACKUP_GATE_ENABLED = 'false';
  await Promise.all(models.map(model => model.collection.deleteMany({})));
  const { control } = await backupDatabases();
  await control.dropDatabase();
  await PaperAccountModel.create({ userId, cash: 100_000, startingCash: 100_000, resetCount: 0 });
});

afterAll(async () => {
  await mongoose.disconnect();
  await replica?.stop();
});

describe('transactional order receipts', () => {
  it.each(['market', 'limit', 'stop'] as const)('replays a %s order without another order or cash mutation', async type => {
    const input = order(type);
    const first = await placeOrderForUser(userId, input);
    const account = await PaperAccountModel.findOne({ userId }).lean();
    const quotes = vi.spyOn(stockProvider, 'getStockQuote').mockRejectedValue(new Error('provider offline'));
    const retry = await placeOrderForUser(userId, input);
    expect(quotes).not.toHaveBeenCalled();
    expect(first.ok).toBe(true);
    expect(retry.ok && first.ok && retry.receipt).toEqual(first.ok && first.receipt);
    expect(retry.ok && retry.replayed).toBe(true);
    expect(await PaperOrderModel.countDocuments({ userId })).toBe(1);
    expect((await PaperAccountModel.findOne({ userId }))?.cash).toBe(account?.cash);
    expect(await PaperTradeModel.countDocuments({ userId })).toBe(type === 'market' ? 1 : 0);
  });

  it('concurrent duplicates commit exactly once and return the same receipt', async () => {
    const input = order();
    const results = await Promise.all(Array.from({ length: 5 }, () => placeOrderForUser(userId, input)));
    expect(results.every(result => result.ok)).toBe(true);
    expect(new Set(results.map(result => result.ok && result.receipt.orderId)).size).toBe(1);
    expect(await PaperTradeModel.countDocuments({ userId })).toBe(1);
    expect((await PaperPositionModel.findOne({ userId }))?.quantity).toBe(2);
  });

  it('rejects reusing an accepted ID with changed details', async () => {
    const input = order();
    await placeOrderForUser(userId, input);
    const retry = await placeOrderForUser(userId, { ...input, quantity: 3 });
    expect(retry.ok).toBe(false);
    expect(await PaperTradeModel.countDocuments({ userId })).toBe(1);
  });

  it('keeps receipts across reset so delayed retries do not recreate trades', async () => {
    const input = order();
    const first = await placeOrderForUser(userId, input);
    await resetAccountForUser(userId);
    const retry = await placeOrderForUser(userId, input);
    expect(retry.ok && retry.receipt).toEqual(first.ok && first.receipt);
    expect(await PaperOrderModel.countDocuments({ userId })).toBe(0);
    expect((await PaperAccountModel.findOne({ userId }))?.cash).toBe(100_000);
  });

  it('returns success after a committed fill even if equity sampling fails', async () => {
    vi.spyOn(PaperEquityPointModel, 'findOne').mockImplementationOnce(() => { throw new Error('sample unavailable'); });
    const result = await placeOrderForUser(userId, order());
    expect(result.ok).toBe(true);
    expect(await PaperTradeModel.countDocuments({ userId })).toBe(1);
    expect((await PaperWorkModel.findOne({ userId }))?.status).toBe('ready');
  });

  it('the server action returns a receipt when its response snapshot fails', async () => {
    vi.spyOn(orderEngine, 'buildSnapshot').mockRejectedValueOnce(new Error('quotes unavailable'));
    const result = await placeOrderAction(order());
    expect(result.success).toBe(true);
    expect(result.success && result.data.snapshot).toBeNull();
    expect(result.success && result.data.receipt.orderId).toBeTruthy();
    expect(await PaperTradeModel.countDocuments({ userId })).toBe(1);
  });

  it('rolls back the receipt and wakeup with a failed trade write, allowing a safe retry', async () => {
    const input = order();
    vi.spyOn(PaperTradeModel, 'create').mockImplementationOnce(() => { throw new Error('trade write failed'); });
    await expect(placeOrderForUser(userId, input)).rejects.toThrow('trade write failed');
    expect(await PaperSubmissionModel.countDocuments()).toBe(0);
    expect(await PaperOrderModel.countDocuments()).toBe(0);
    expect(await PaperWorkModel.countDocuments()).toBe(0);
    expect((await PaperAccountModel.findOne({ userId }))?.cash).toBe(100_000);
    expect((await placeOrderForUser(userId, input)).ok).toBe(true);
  });

  it('preserves claimed work while atomically requesting another sweep', async () => {
    await PaperWorkModel.create({ userId, status: 'claimed', claimedBy: 'worker-a', claimedAt: new Date(), reason: 'test' });
    expect((await placeOrderForUser(userId, order('limit'))).ok).toBe(true);
    const work = await PaperWorkModel.findOne({ userId });
    expect(work?.status).toBe('claimed');
    expect(work?.claimedBy).toBe('worker-a');
    expect(work?.pendingWork).toBe(true);
  });

  it('persists simulated risk acknowledgement under write permit protection', async () => {
    const res = await acknowledgeSimulatedRisk();
    expect(res.success).toBe(true);
    expect(res.success && res.data.acknowledged).toBe(true);
    const account = await PaperAccountModel.findOne({ userId });
    expect(account?.hasAcknowledgedSimulatedRisk).toBe(true);
    expect(account?.acknowledgedSimulatedRiskAt).toBeInstanceOf(Date);
  });
});

describe('backup ownership', () => {
  it('the losing job cannot freeze or release the winning job, and writes remain blocked', async () => {
    process.env.BACKUP_GATE_ENABLED = 'true';
    await beginBackupDrain('job-a', 60_000);
    await expect(beginBackupDrain('job-b', 60_000)).rejects.toThrow('already active');
    await expect(freezeBackupGate('job-b')).rejects.toThrow();
    await freezeBackupGate('job-a');
    await releaseBackupGate('job-b');
    await expect(withWritePermit('test', async () => true)).rejects.toThrow('Writes are temporarily paused');
    await releaseBackupGate('job-a');
    expect(await withWritePermit('test', async () => true)).toBe(true);
  });

  it('a stale owner cannot release the replacement owner after expiry recovery', async () => {
    await beginBackupDrain('job-a', 60_000);
    const { control } = await backupDatabases();
    await control.collection(BACKUP_CONTROL_COLLECTION).updateOne({ _id: BACKUP_CONTROL_ID } as never, { $set: { leaseExpiresAt: new Date(0) } });
    expect(await recoverExpiredBackupGate()).toBe(true);
    await beginBackupDrain('job-b', 60_000);
    await releaseBackupGate('job-a');
    await freezeBackupGate('job-b');
    const gate = await control.collection(BACKUP_CONTROL_COLLECTION).findOne({ _id: BACKUP_CONTROL_ID } as never);
    expect(gate?.ownerId).toBe('job-b');
    expect(gate?.state).toBe('frozen');
  });
});
