import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { resolve } from 'node:path';

vi.mock('../../database/mongoose.ts', () => ({ connectToDatabase: async () => mongoose }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('../../lib/better-auth/auth.ts', () => ({ getAuth: async () => ({ api: {
  getSession: async () => ({ user: { id: 'quota-safety-test' } }),
} }) }));
vi.mock('../../lib/better-auth/session.ts', () => ({ getSessionUserId: async () => 'quota-safety-test' }));
vi.mock('../../lib/observability/store.ts', () => ({ recordAccountDeletion: async () => true, recordActivity: async () => {} }));
vi.mock('../../lib/redis/ai-context-cache.ts', () => ({ invalidateAiContextCache: async () => {} }));
vi.mock('../../lib/redis/alert-symbols.ts', () => ({
  addAlertSymbol: async () => {}, removeAlertSymbol: async () => {}, getAlertSymbols: async () => [],
}));
vi.mock('../../lib/paper-trading/pricing.ts', () => ({
  getPricesForSymbols: async () => ({ AAPL: 200 }),
  getQuotesForSymbols: async () => ({ AAPL: { price: 200, changePercent: 0 } }),
  getVolumeStats: async () => ({}),
}));
const leaderboardRows = vi.hoisted(() => ({ value: [] as Array<{ userId: string; score: number }> }));
vi.mock('../../lib/redis/leaderboard.ts', () => ({
  getTopLeaderboard: async () => leaderboardRows.value,
  removeFromLeaderboard: async (id: string) => { leaderboardRows.value = leaderboardRows.value.filter(row => row.userId !== id); },
  updateLeaderboardScore: async () => {},
}));

import { UserQuotaModel } from '../../database/models/userQuota.model.ts';
import { PriceAlertModel } from '../../database/models/alert.model.ts';
import { Watchlist } from '../../database/models/watchlist.model.ts';
import { createAlertForUser, deleteAlertForUser, reactivateAlertForUser, evaluateActiveAlerts } from '../../lib/alerts/alert-engine.ts';
import { withQuotaMutation } from '../../lib/quota.ts';
import { deleteAccount } from '../../lib/actions/profile.actions.ts';
import { addToWatchlist } from '../../lib/actions/watchlist.actions.ts';
import { beginBackupDrain, releaseBackupGate } from '../../database/backup-gate.ts';
import { OutboundEmailModel, EmailSuppressionModel, ResendWebhookEventModel } from '../../database/models/outboundEmail.model.ts';
import { PaperAccountModel, PaperPositionModel } from '../../database/models/paperTrading.model.ts';
import { recordResendWebhookEvent } from '../../lib/email/delivery.ts';
import { getLeaderboard } from '../../lib/paper-trading/order-engine.ts';

let replica: MongoMemoryReplSet;
const userId = 'quota-safety-test';
const input = { symbol: 'AAPL', company: 'Apple', condition: 'above' as const, threshold: 100 };
const activeCount = () => PriceAlertModel.countDocuments({ userId, status: 'active' });
const storedCount = async () => (await UserQuotaModel.findOne({ userId }))?.activeAlerts;

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1 }, instanceOpts: [{ launchTimeout: 60_000 }],
    binary: { version: '8.2.6', downloadDir: resolve('node_modules/.cache/mongodb-memory-server') },
  });
  await mongoose.connect(replica.getUri('wows_quota_safety_test'));
  await Promise.all([UserQuotaModel.init(), PriceAlertModel.init(), Watchlist.init(), OutboundEmailModel.init(), EmailSuppressionModel.init(), ResendWebhookEventModel.init(), PaperAccountModel.init()]);
}, 180_000);
beforeEach(async () => {
  vi.restoreAllMocks();
  process.env.BACKUP_GATE_ENABLED = 'false';
  leaderboardRows.value = [];
  await Promise.all(Object.values(mongoose.models).map(model => model.deleteMany({})));
});
afterAll(async () => { await mongoose.disconnect(); await replica?.stop(); });

it('rejects concurrent duplicate alerts without reserving additional slots', async () => {
  const results = await Promise.all(Array.from({ length: 4 }, () => createAlertForUser(userId, input)));
  expect(results.filter(result => result.success)).toHaveLength(1);
  expect(await activeCount()).toBe(1);
  expect(await storedCount()).toBe(1);
});

it('acknowledges concurrent watchlist additions while retaining one row per asset', async () => {
  const symbols = ['AAPL', 'AAPL', 'BTC', 'BTC-USD', 'BTC-USDT'];
  const results = await Promise.all(symbols.map((symbol) => addToWatchlist(symbol, symbol)));
  expect(results).toEqual(symbols.map(() => ({ success: true })));
  const rows = await Watchlist.find({ userId }).lean();
  expect(rows).toHaveLength(2);
  expect(rows.map((row) => row.symbol)).toContain('AAPL');
  expect((await UserQuotaModel.findOne({ userId }))?.watchlistItems).toBe(2);
});

it('serializes concurrent creations at the 50-alert limit', async () => {
  await PriceAlertModel.insertMany(Array.from({ length: 49 }, (_, i) => ({ ...input, userId, threshold: i + 1 })));
  const results = await Promise.all([100, 101, 102].map(threshold => createAlertForUser(userId, { ...input, threshold })));
  expect(results.filter(result => result.success)).toHaveLength(1);
  expect(await activeCount()).toBe(50);
  expect(await storedCount()).toBe(50);
});

it('repairs leaked counts from older reservations using source documents', async () => {
  await UserQuotaModel.create({ userId, activeAlerts: 50, alertsInitialized: true });
  expect((await createAlertForUser(userId, input)).success).toBe(true);
  expect(await storedCount()).toBe(1);
});

it('rolls back reactivation errors and allows a subsequent retry', async () => {
  const alert = await PriceAlertModel.create({ ...input, userId, status: 'triggered' });
  vi.spyOn(PriceAlertModel, 'updateOne').mockImplementationOnce(() => { throw new Error('write unavailable'); });
  await expect(reactivateAlertForUser(userId, String(alert._id))).rejects.toThrow('write unavailable');
  expect(await activeCount()).toBe(0);
  expect(await storedCount()).toBe(0);
  expect((await reactivateAlertForUser(userId, String(alert._id))).success).toBe(true);
  expect(await storedCount()).toBe(1);
});

it('reactivates the same alert concurrently without counting it twice', async () => {
  const alert = await PriceAlertModel.create({ ...input, userId, status: 'triggered' });
  const results = await Promise.all(Array.from({ length: 4 }, () => reactivateAlertForUser(userId, String(alert._id))));
  expect(results.every(result => result.success)).toBe(true);
  expect(await storedCount()).toBe(1);
});

it('missing and malformed alert IDs cannot leak a slot', async () => {
  expect((await reactivateAlertForUser(userId, String(new mongoose.Types.ObjectId()))).success).toBe(false);
  await expect(reactivateAlertForUser(userId, 'malformed')).rejects.toThrow();
  expect(await storedCount()).toBe(0);
});

it('rolls back source writes as well as counters when a mutation fails', async () => {
  await expect(withQuotaMutation(userId, 'activeAlerts', PriceAlertModel, { userId, status: 'active' }, async session => {
    await PriceAlertModel.create([{ ...input, userId }], { session });
    throw new Error('after write failure');
  })).rejects.toThrow('after write failure');
  expect(await activeCount()).toBe(0);
  expect(await storedCount()).toBe(0);
});

it('trigger and deletion races leave the exact surviving active count', async () => {
  const first = await createAlertForUser(userId, input);
  await createAlertForUser(userId, { ...input, threshold: 1000 });
  await Promise.all([evaluateActiveAlerts(), deleteAlertForUser(userId, first.alert!.id)]);
  expect(await activeCount()).toBe(1);
  expect(await storedCount()).toBe(1);
});

it('deleting an account purges its quota while retaining another user’s quota', async () => {
  await UserQuotaModel.create([{ userId, activeAlerts: 12 }, { userId: 'other-user', activeAlerts: 4 }]);
  expect((await deleteAccount()).success).toBe(true);
  expect(await UserQuotaModel.exists({ userId })).toBeNull();
  expect((await UserQuotaModel.findOne({ userId: 'other-user' }))?.activeAlerts).toBe(4);
});

it('account deletion rolls back every collection when one deletion fails', async () => {
  await mongoose.connection.db!.collection('user').insertOne({ id: userId });
  await PaperAccountModel.create({ userId, cash: 100_000, startingCash: 100_000 });
  vi.spyOn(PaperPositionModel, 'deleteMany').mockRejectedValueOnce(new Error('temporary write failure'));
  expect((await deleteAccount()).success).toBe(false);
  expect(await PaperAccountModel.countDocuments({ userId })).toBe(1);
  expect(await mongoose.connection.db!.collection('user').countDocuments({ id: userId })).toBe(1);
});

it('account deletion removes queued user email content', async () => {
  await mongoose.connection.db!.collection('user').insertOne({ id: userId });
  await OutboundEmailModel.create({
    idempotencyKey: 'delete-email', userId, stream: 'alert', recipient: 'private@example.invalid',
    subject: 'Private alert', html: 'private holdings', text: 'private holdings',
    fromLocalPart: 'alerts', replyTo: 'support@example.invalid',
  });
  expect((await deleteAccount()).success).toBe(true);
  expect(await OutboundEmailModel.countDocuments({ userId })).toBe(0);
});

it('webhook retries apply effects after a transactional failure', async () => {
  const payload = {
    type: 'email.bounced', created_at: new Date().toISOString(),
    data: { email_id: 'provider-email', to: ['bounce@example.invalid'] },
  };
  vi.spyOn(EmailSuppressionModel, 'updateOne').mockImplementationOnce(() => { throw new Error('temporary write failure'); });
  await expect(recordResendWebhookEvent('email', 'provider-event', payload as never)).rejects.toThrow();
  expect(await ResendWebhookEventModel.countDocuments()).toBe(0);
  await recordResendWebhookEvent('email', 'provider-event', payload as never);
  expect(await EmailSuppressionModel.countDocuments({ recipient: 'bounce@example.invalid' })).toBe(1);
  expect((await ResendWebhookEventModel.findOne({ providerEventId: 'provider-event' }))?.processedAt).toBeTruthy();
});

it('processes simultaneous duplicate webhooks once without losing their effects', async () => {
  const payload = {
    type: 'email.complained', created_at: new Date().toISOString(),
    data: { email_id: 'provider-email-duplicate', to: ['complaint@example.invalid'] },
  };
  await Promise.all([
    recordResendWebhookEvent('email', 'duplicate-event', payload as never),
    recordResendWebhookEvent('email', 'duplicate-event', payload as never),
  ]);
  expect(await ResendWebhookEventModel.countDocuments({ providerEventId: 'duplicate-event' })).toBe(1);
  expect(await EmailSuppressionModel.countDocuments({ recipient: 'complaint@example.invalid' })).toBe(1);
});

it('filters stale cached leaderboard members with no eligible account', async () => {
  leaderboardRows.value = [{ userId: 'deleted-user', score: 99 }];
  expect(await getLeaderboard(null)).toEqual([]);
  expect(leaderboardRows.value).toEqual([]);
});

it('filters historical orphaned trading rows whose auth user was deleted', async () => {
  await PaperAccountModel.create({ userId: 'orphan-user', cash: 100_000, startingCash: 100_000 });
  await PaperPositionModel.create({
    userId: 'orphan-user', symbol: 'AAPL', assetType: 'stock', quantity: 1,
    currency: 'USD', avgCostNative: 100, costBasisUsd: 100,
  });
  leaderboardRows.value = [{ userId: 'orphan-user', score: 42 }];
  expect(await getLeaderboard(null)).toEqual([]);
  expect(leaderboardRows.value).toEqual([]);
});

it('can load eligible traders beyond the public top-50 leaderboard window', async () => {
  const users = Array.from({ length: 51 }, (_, index) => ({
    id: `ranked-user-${String(index).padStart(2, '0')}`,
    name: `Ranked User ${index}`,
  }));
  await mongoose.connection.db!.collection('user').insertMany(users);
  await PaperAccountModel.insertMany(users.map(({ id }, index) => ({
    userId: id,
    cash: 100_000 + index,
    startingCash: 100_000,
  })));
  await PaperPositionModel.insertMany(users.map(({ id }) => ({
    userId: id,
    symbol: 'AAPL',
    assetType: 'stock',
    quantity: 1,
    currency: 'USD',
    avgCostNative: 200,
    costBasisUsd: 200,
  })));

  expect(await getLeaderboard(null)).toHaveLength(50);
  const expanded = await getLeaderboard(null, 100);
  expect(expanded).toHaveLength(51);
  expect(expanded.some(row => row.userId === 'ranked-user-00')).toBe(true);
});

it('quota mutations honor the backup gate and resume after release', async () => {
  process.env.BACKUP_GATE_ENABLED = 'true';
  expect((await createAlertForUser(userId, input)).success).toBe(true);
  await beginBackupDrain('quota-backup', 60_000);
  try {
    await expect(createAlertForUser(userId, { ...input, threshold: 101 })).rejects.toThrow('Writes are temporarily paused');
    expect(await storedCount()).toBe(1);
  } finally {
    await releaseBackupGate('quota-backup');
  }
  expect((await createAlertForUser(userId, { ...input, threshold: 101 })).success).toBe(true);
  expect(await storedCount()).toBe(2);
});
