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
  getQuoteTimestamp: () => undefined,
  recordQuoteTimestamp: () => {},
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
import { placeOrderForUser, resetAccountForUser, evaluateUserOpenOrders } from '../../lib/paper-trading/order-engine.ts';
import * as orderEngine from '../../lib/paper-trading/order-engine.ts';
import * as exchangeMetadata from '../../lib/exchange-metadata.ts';
import * as stockProvider from '../../lib/actions/finnhub.actions.ts';
import { placeOrder as placeOrderAction, acknowledgeSimulatedRisk } from '../../lib/actions/paperTrading.actions.ts';
import { beginBackupDrain, freezeBackupGate, releaseBackupGate, recoverExpiredBackupGate, backupDatabases, BACKUP_CONTROL_COLLECTION, BACKUP_CONTROL_ID, withWritePermit } from '../../database/backup-gate.ts';
import { instrumentClassification } from '../../lib/markets/instrument-classification.ts';
import { shouldFill, computeFillPrice } from '../../lib/paper-trading/engine.ts';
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

  it('resting equity limit orders remain open on weekends and do not fill off-hours until session opens', async () => {
    const weekendDate = new Date('2026-10-17T14:00:00Z'); // Saturday
    const mondayDate = new Date('2026-10-19T14:30:00Z'); // Monday 10:30 AM ET

    const limitOrderInput = {
      requestId: 'weekend-limit-order-1',
      symbol: 'AAPL',
      assetType: 'stock' as const,
      side: 'buy' as const,
      type: 'limit' as const,
      quantity: 1,
      limitPrice: 150,
      timeInForce: 'gtc' as const,
      allowOffHours: false,
      referenceDate: weekendDate,
    };

    const res = await placeOrderForUser(userId, limitOrderInput);
    expect(res.ok).toBe(true);

    const restingOrder = await PaperOrderModel.findOne({ userId, symbol: 'AAPL', status: 'open' });
    expect(restingOrder).not.toBeNull();
    expect(restingOrder?.status).toBe('open');

    // Mongoose timestamps use the real clock; align placement with the
    // simulated session so this fixture remains valid after October 2026.
    await PaperOrderModel.collection.updateOne({ _id: restingOrder!._id }, { $set: { createdAt: weekendDate } });

    // Sweep on weekend: must remain open
    await evaluateUserOpenOrders(userId, undefined, { AAPL: 140 }, { referenceDate: weekendDate, allowOffHours: false });
    const stillResting = await PaperOrderModel.findById(restingOrder?._id);
    expect(stillResting?.status).toBe('open');

    // Sweep on Monday regular session with verified print timestamp: fills cleanly
    await evaluateUserOpenOrders(userId, undefined, { AAPL: 140 }, { referenceDate: mondayDate, allowOffHours: false, quoteTimestamps: { AAPL: mondayDate.getTime() } });
    const filledOrder = await PaperOrderModel.findById(restingOrder?._id);
    expect(filledOrder?.status).toBe('filled');
  });

  it('resting equity orders strictly reject execution when quote timestamp is missing, null, or zero', async () => {
    const mondayDate = new Date('2026-10-19T14:30:00Z'); // Monday 10:30 AM ET

    const limitOrderInput = {
      requestId: 'missing-timestamp-regression-1',
      symbol: 'GOOGL',
      assetType: 'stock' as const,
      side: 'buy' as const,
      type: 'limit' as const,
      quantity: 1,
      limitPrice: 180,
      timeInForce: 'gtc' as const,
      allowOffHours: false,
      referenceDate: mondayDate,
    };

    const res = await placeOrderForUser(userId, limitOrderInput);
    expect(res.ok).toBe(true);

    const restingOrder = await PaperOrderModel.findOne({ userId, symbol: 'GOOGL', status: 'open' });
    expect(restingOrder?.status).toBe('open');
    await PaperOrderModel.collection.updateOne({ _id: restingOrder!._id }, {
      $set: { createdAt: new Date(mondayDate.getTime() - 60_000) },
    });

    // Case A: Quote timestamp is undefined (omitted) -> must NOT fill
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { GOOGL: 170 },
      { referenceDate: mondayDate, allowOffHours: false, quoteTimestamps: {} },
    );
    let orderDoc = await PaperOrderModel.findById(restingOrder?._id);
    expect(orderDoc?.status).toBe('open');

    // Case B: Quote timestamp is 0 -> must NOT fill
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { GOOGL: 170 },
      { referenceDate: mondayDate, allowOffHours: false, quoteTimestamps: { GOOGL: 0 } },
    );
    orderDoc = await PaperOrderModel.findById(restingOrder?._id);
    expect(orderDoc?.status).toBe('open');

    // Case C: Valid verified quote timestamp from current session -> fills cleanly
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { GOOGL: 170 },
      { referenceDate: mondayDate, allowOffHours: false, quoteTimestamps: { GOOGL: mondayDate.getTime() } },
    );
    orderDoc = await PaperOrderModel.findById(restingOrder?._id);
    expect(orderDoc?.status).toBe('filled');
  });

  it('resting limit orders on Monday open do not fill against stale prior-session quotes', async () => {
    const weekendDate = new Date('2026-10-17T14:00:00Z'); // Saturday
    const mondayDate = new Date('2026-10-19T13:35:00Z'); // Monday 9:35 AM ET (session open is 9:30 AM ET = 13:30 UTC)
    const fridayCloseTime = new Date('2026-10-16T20:00:00Z').getTime(); // Friday 4:00 PM ET
    const mondayPrintTime = new Date('2026-10-19T13:32:00Z').getTime(); // Monday 9:32 AM ET

    const limitOrderInput = {
      requestId: 'monday-stale-quote-test-1',
      symbol: 'MSFT',
      assetType: 'stock' as const,
      side: 'buy' as const,
      type: 'limit' as const,
      quantity: 1,
      limitPrice: 300,
      timeInForce: 'gtc' as const,
      allowOffHours: false,
      referenceDate: weekendDate,
    };

    const res = await placeOrderForUser(userId, limitOrderInput);
    expect(res.ok).toBe(true);

    const restingOrder = await PaperOrderModel.findOne({ userId, symbol: 'MSFT', status: 'open' });
    expect(restingOrder?.status).toBe('open');
    await PaperOrderModel.collection.updateOne({ _id: restingOrder!._id }, { $set: { createdAt: weekendDate } });

    // Monday session is open, but incoming quote is still the Friday close: order must NOT fill
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { MSFT: 290 },
      {
        referenceDate: mondayDate,
        allowOffHours: false,
        quoteTimestamps: { MSFT: fridayCloseTime },
      },
    );
    const stillOpen = await PaperOrderModel.findById(restingOrder?._id);
    expect(stillOpen?.status).toBe('open');

    // Monday fresh print arrives after market open: order fills cleanly
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { MSFT: 290 },
      {
        referenceDate: mondayDate,
        allowOffHours: false,
        quoteTimestamps: { MSFT: mondayPrintTime },
      },
    );
    const filled = await PaperOrderModel.findById(restingOrder?._id);
    expect(filled?.status).toBe('filled');
  });

  it('fails safe when exchange session status cannot be determined', async () => {
    // When exchange metadata is unknown or null, market orders are rejected safely
    vi.spyOn(exchangeMetadata, 'getMarketStatus').mockReturnValueOnce(null);
    const unknownMarketOrder = {
      requestId: 'unknown-venue-order-1',
      symbol: 'AAPL',
      assetType: 'stock' as const,
      side: 'buy' as const,
      type: 'market' as const,
      quantity: 1,
      allowOffHours: false,
    };
    const res = await placeOrderForUser(userId, unknownMarketOrder);
    expect(res.ok).toBe(false);
    expect(!res.ok && res.error).toMatch(/Market is currently closed or session status is unknown/);
  });

  it('margin call on weekends does not liquidate closed equity positions off-hours', async () => {
    const weekendDate = new Date('2026-10-17T14:00:00Z'); // Saturday
    const account = await PaperAccountModel.findOne({ userId });
    expect(account).not.toBeNull();

    // Create a losing stock position
    await PaperPositionModel.create({
      userId,
      symbol: 'NVDA',
      assetType: 'stock',
      quantity: 10,
      avgCostNative: 200,
      costBasisUsd: 2000,
      currency: 'USD',
    });

    // Run margin call on weekend with prices showing a drop
    const result = await orderEngine.runMarginCall(userId, account!, {
      referenceDate: weekendDate,
      allowOffHours: false,
      prices: { NVDA: 50 },
    });

    // NVDA equity market is closed on Saturday, so it must NOT be liquidated
    expect(result.liquidated).toBe(0);
    const pos = await PaperPositionModel.findOne({ userId, symbol: 'NVDA' });
    expect(pos?.quantity).toBe(10);
  });

  it('enforces exact quote timestamp boundaries, rejecting quotes predating order placement or stale/future prints', async () => {
    const mondaySessionOpen = new Date('2026-10-19T13:30:00Z'); // 9:30 AM ET
    const orderCreatedAt = new Date('2026-10-19T14:00:00Z'); // 10:00 AM ET (intraday)
    const evalDate = new Date('2026-10-19T14:02:00Z'); // 10:02 AM ET

    // Create an open resting order placed at 14:00:00Z
    const restingOrder = await PaperOrderModel.create({
      userId,
      symbol: 'AAPL',
      assetType: 'stock',
      side: 'buy',
      type: 'limit',
      quantity: 1,
      limitPrice: 150,
      timeInForce: 'gtc',
      status: 'open',
      createdAt: orderCreatedAt,
    });

    // 1. Quote timestamped 61s before order creation (13:58:59Z): MUST NOT fill
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { AAPL: 145 },
      {
        referenceDate: evalDate,
        allowOffHours: false,
        quoteTimestamps: { AAPL: orderCreatedAt.getTime() - 61_000 },
      },
    );
    let doc = await PaperOrderModel.findById(restingOrder._id);
    expect(doc?.status).toBe('open');

    // 2. Quote timestamped 59s before order creation (13:59:01Z): MUST NOT fill (no pre-order tolerance window)
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { AAPL: 145 },
      {
        referenceDate: evalDate,
        allowOffHours: false,
        quoteTimestamps: { AAPL: orderCreatedAt.getTime() - 59_000 },
      },
    );
    doc = await PaperOrderModel.findById(restingOrder._id);
    expect(doc?.status).toBe('open');

    // 3. Quote timestamped 30s before order creation (13:59:30Z): MUST NOT fill
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { AAPL: 145 },
      {
        referenceDate: evalDate,
        allowOffHours: false,
        quoteTimestamps: { AAPL: orderCreatedAt.getTime() - 30_000 },
      },
    );
    doc = await PaperOrderModel.findById(restingOrder._id);
    expect(doc?.status).toBe('open');

    // 4. Quote timestamped in the future (30 minutes beyond evalDate): MUST NOT fill
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { AAPL: 145 },
      {
        referenceDate: evalDate,
        allowOffHours: false,
        quoteTimestamps: { AAPL: evalDate.getTime() + 1_800_000 },
      },
    );
    doc = await PaperOrderModel.findById(restingOrder._id);
    expect(doc?.status).toBe('open');

    // 5. Quote valid historically but stale relative to current time (> 5 minutes old relative to evalDate): MUST NOT fill
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { AAPL: 145 },
      {
        referenceDate: new Date('2026-10-19T14:15:00Z'),
        allowOffHours: false,
        quoteTimestamps: { AAPL: orderCreatedAt.getTime() + 10_000 }, // 14:00:10Z is 14m50s older than 14:15:00Z
      },
    );
    doc = await PaperOrderModel.findById(restingOrder._id);
    expect(doc?.status).toBe('open');

    // 6. Quote at or after order creation within fresh window: fills cleanly
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { AAPL: 145 },
      {
        referenceDate: evalDate,
        allowOffHours: false,
        quoteTimestamps: { AAPL: orderCreatedAt.getTime() + 5_000 }, // 5s after order creation
      },
    );
    doc = await PaperOrderModel.findById(restingOrder._id);
    expect(doc?.status).toBe('filled');
  });

  it('guarantees stop-limit orders cannot manufacture fills via price clamping on gapping markets', async () => {
    // Buy Stop-Limit: stopPrice = 100, limitPrice = 102
    // 1. Below stop: not triggered -> does not fill
    expect(shouldFill('stop', 'buy', 98, 102, 100)).toBe(false);

    // 2. Market gaps above limit to 105: stop is triggered (105 >= 100), but limit is violated (105 > 102) -> does NOT fill
    expect(shouldFill('stop', 'buy', 105, 102, 100)).toBe(false);

    // 3. Market trades within limit at 101: stop triggered and marketable -> fills cleanly
    expect(shouldFill('stop', 'buy', 101, 102, 100)).toBe(true);
    const buyFill = computeFillPrice('buy', 'stop', 101, 102, 100);
    expect(buyFill).toBeLessThanOrEqual(102);

    // Sell Stop-Limit: stopPrice = 100, limitPrice = 98
    // 1. Above stop: not triggered -> does not fill
    expect(shouldFill('stop', 'sell', 102, 98, 100)).toBe(false);

    // 2. Market gaps below limit to 95: stop triggered (95 <= 100), but limit violated (95 < 98) -> does NOT fill
    expect(shouldFill('stop', 'sell', 95, 98, 100)).toBe(false);

    // 3. Market trades within limit at 99: stop triggered and marketable -> fills cleanly
    expect(shouldFill('stop', 'sell', 99, 98, 100)).toBe(true);
    const sellFill = computeFillPrice('sell', 'stop', 99, 98, 100);
    expect(sellFill).toBeGreaterThanOrEqual(98);
  });

  it('verifies authoritative listing venues and ETF classifications', () => {
    expect(exchangeMetadata.exchangeForSymbol('META')).toBe('NASDAQ');
    expect(exchangeMetadata.exchangeForSymbol('AAPL')).toBe('NASDAQ');
    expect(exchangeMetadata.exchangeForSymbol('MSFT')).toBe('NASDAQ');
    expect(exchangeMetadata.exchangeForSymbol('NVDA')).toBe('NASDAQ');
    expect(exchangeMetadata.exchangeForSymbol('QQQ')).toBe('NASDAQ');
    expect(exchangeMetadata.exchangeForSymbol('GLD')).toBe('ARCA');
    expect(exchangeMetadata.exchangeForSymbol('DIS')).toBe('NYSE');
    expect(exchangeMetadata.exchangeForSymbol('ORCL')).toBe('NYSE');

    expect(instrumentClassification('QQQ')?.kind).toBe('ETF');
    expect(instrumentClassification('GLD')?.kind).toBe('ETF');
    expect(instrumentClassification('SPY')?.kind).toBe('ETF');
  });

  it('persists stop-limit triggered state across evaluations so gap-through orders execute cleanly when marketable', async () => {
    const mondaySessionOpen = new Date('2026-10-19T13:30:00Z');
    const orderCreatedAt = new Date('2026-10-19T14:00:00Z');
    let evalTime = new Date('2026-10-19T14:01:00Z');

    // Create a Buy Stop-Limit: stopPrice = 100, limitPrice = 102
    const stopLimitOrder = await PaperOrderModel.create({
      userId,
      symbol: 'MSFT',
      assetType: 'stock',
      side: 'buy',
      type: 'stop',
      quantity: 1,
      stopPrice: 100,
      limitPrice: 102,
      timeInForce: 'gtc',
      status: 'open',
      createdAt: orderCreatedAt,
    });

    // Evaluation 1: Price is 98 (below stop of 100, though <= limit of 102)
    // Order MUST NOT fill, and triggeredAt must NOT be set
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { MSFT: 98 },
      {
        referenceDate: evalTime,
        allowOffHours: false,
        quoteTimestamps: { MSFT: evalTime.getTime() },
      },
    );
    let doc = await PaperOrderModel.findById(stopLimitOrder._id);
    expect(doc?.status).toBe('open');
    expect(doc?.triggeredAt).toBeUndefined();

    // Evaluation 2: Price gaps up to 105 (crosses stop of 100, but exceeds limit of 102)
    evalTime = new Date('2026-10-19T14:02:00Z');
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { MSFT: 105 },
      {
        referenceDate: evalTime,
        allowOffHours: false,
        quoteTimestamps: { MSFT: evalTime.getTime() },
      },
    );
    doc = await PaperOrderModel.findById(stopLimitOrder._id);
    expect(doc?.status).toBe('open'); // Stays open, no manufactured clamp fill
    expect(doc?.triggeredAt).toBeDefined(); // Triggered state IS persisted!

    // Evaluation 3: Restart-and-resume simulation
    // Price falls to 98 (which is <= limit of 102, but now below original stop of 100).
    // Because the stop was already triggered at 105 and persisted in MongoDB across the restart,
    // the order behaves as an active limit order and MUST fill with price improvement (not needing to cross 100 again).
    evalTime = new Date('2026-10-19T14:03:00Z');
    // Clear any local caches / simulate fresh worker evaluation
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { MSFT: 98 },
      {
        referenceDate: evalTime,
        allowOffHours: false,
        quoteTimestamps: { MSFT: evalTime.getTime() },
      },
    );
    doc = await PaperOrderModel.findById(stopLimitOrder._id);
    expect(doc?.status).toBe('filled');
    expect(doc?.filledPrice).toBeLessThanOrEqual(102);
    expect(doc?.filledPrice).toBeLessThan(100); // Filled with price improvement at ~98.05!
  });

  it('persists sell stop-limit triggers across restart and executes correctly when marketable', async () => {
    const orderCreatedAt = new Date('2026-10-19T14:00:00Z');
    let evalTime = new Date('2026-10-19T14:01:00Z');

    // Create a Sell Stop-Limit: stopPrice = 100, limitPrice = 98 (placed when market was 105)
    const sellStopLimit = await PaperOrderModel.create({
      userId,
      symbol: 'GOOGL',
      assetType: 'stock',
      side: 'sell',
      type: 'stop',
      quantity: 1,
      stopPrice: 100,
      limitPrice: 98,
      timeInForce: 'gtc',
      status: 'open',
      createdAt: orderCreatedAt,
    });

    // Eval 1: Market at 102 (above stop 100, though >= limit 98) -> does NOT trigger or fill
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { GOOGL: 102 },
      {
        referenceDate: evalTime,
        allowOffHours: false,
        quoteTimestamps: { GOOGL: evalTime.getTime() },
      },
    );
    let doc = await PaperOrderModel.findById(sellStopLimit._id);
    expect(doc?.status).toBe('open');
    expect(doc?.triggeredAt).toBeUndefined();

    // Eval 2: Market gaps down to 95 (crosses stop 100, but breaches limit 95 < 98)
    // MUST NOT fill at 95 (no manufactured clamp), but triggeredAt IS atomically persisted
    evalTime = new Date('2026-10-19T14:02:00Z');
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { GOOGL: 95 },
      {
        referenceDate: evalTime,
        allowOffHours: false,
        quoteTimestamps: { GOOGL: evalTime.getTime() },
      },
    );
    doc = await PaperOrderModel.findById(sellStopLimit._id);
    expect(doc?.status).toBe('open');
    expect(doc?.triggeredAt).toBeDefined();

    // Eval 3: Restart simulation: market recovers to 99 (marketable >= 98 limit)
    // Fills cleanly at >= 98 limit floor
    evalTime = new Date('2026-10-19T14:03:00Z');
    await evaluateUserOpenOrders(
      userId,
      undefined,
      { GOOGL: 99 },
      {
        referenceDate: evalTime,
        allowOffHours: false,
        quoteTimestamps: { GOOGL: evalTime.getTime() },
      },
    );
    doc = await PaperOrderModel.findById(sellStopLimit._id);
    expect(doc?.status).toBe('filled');
    expect(doc?.filledPrice).toBeGreaterThanOrEqual(98);
  });

  it('safely coordinates concurrent evaluations of stop triggers and fills without conflict', async () => {
    const orderCreatedAt = new Date('2026-10-19T14:00:00Z');
    const evalTime = new Date('2026-10-19T14:01:00Z');

    // Create an open stop order
    const order = await PaperOrderModel.create({
      userId,
      symbol: 'NVDA',
      assetType: 'stock',
      side: 'buy',
      type: 'stop',
      quantity: 1,
      stopPrice: 100,
      limitPrice: 105,
      timeInForce: 'gtc',
      status: 'open',
      createdAt: orderCreatedAt,
    });

    const findOneAndUpdateSpy = vi.spyOn(PaperOrderModel, 'findOneAndUpdate');
    const updateOneSpy = vi.spyOn(PaperOrderModel, 'updateOne');

    // Run 3 concurrent sweeps evaluating the same order simultaneously when market is at 102
    await Promise.all([
      evaluateUserOpenOrders(userId, undefined, { NVDA: 102 }, { referenceDate: evalTime, allowOffHours: false, quoteTimestamps: { NVDA: evalTime.getTime() } }),
      evaluateUserOpenOrders(userId, undefined, { NVDA: 102 }, { referenceDate: evalTime, allowOffHours: false, quoteTimestamps: { NVDA: evalTime.getTime() } }),
      evaluateUserOpenOrders(userId, undefined, { NVDA: 102 }, { referenceDate: evalTime, allowOffHours: false, quoteTimestamps: { NVDA: evalTime.getTime() } }),
    ]);

    // Concurrency proof: Verify all 3 workers attempted the trigger evaluation and fill transactions
    expect(findOneAndUpdateSpy).toHaveBeenCalledTimes(3);
    expect(updateOneSpy).toHaveBeenCalledTimes(3);
    for (const call of updateOneSpy.mock.calls) {
      const [filter, , options] = call as unknown as [Record<string, unknown>, unknown, { session?: unknown }?];
      expect(filter).toEqual({ _id: String(order._id), userId, status: 'open' });
      expect(options?.session).toBeDefined();
    }

    const doc = await PaperOrderModel.findById(order._id);
    expect(doc?.status).toBe('filled');
    expect(doc?.triggeredAt).toBeDefined();

    // Verify only ONE trade was created (no duplicate fills)
    const trades = await PaperTradeModel.find({ userId, symbol: 'NVDA' });
    expect(trades.length).toBe(1);
    expect(trades[0].quantity).toBe(1);
    expect(trades[0].priceNative).toBeCloseTo(102.051, 2);

    // Verify the account ledger was mutated exactly once
    const account = await PaperAccountModel.findOne({ userId });
    expect(account?.ledgerVersion).toBe(1);
    expect(account?.cash).toBeCloseTo(100_000 - (102.051 + 1), 2); // $102.051 fill + $1 commission

    // Verify the position was updated exactly once
    const positions = await PaperPositionModel.find({ userId, symbol: 'NVDA' });
    expect(positions.length).toBe(1);
    expect(positions[0].quantity).toBe(1);
  });

  it('production mode strictly ignores client referenceDate and allowOffHours overrides', async () => {
    const originalEnv = process.env.NODE_ENV;
    try {
      Object.defineProperty(process.env, 'NODE_ENV', { value: 'production', configurable: true, writable: true, enumerable: true });
      const weekendDate = new Date('2026-10-18T14:00:00Z'); // Sunday

      // Place a resting limit order attempting off-hours override in production
      const res = await placeOrderAction({
        requestId: randomUUID(),
        symbol: 'AAPL',
        assetType: 'stock',
        side: 'buy',
        type: 'limit',
        limitPrice: 150,
        quantity: 1,
        allowOffHours: true, // Attempted override
        referenceDate: weekendDate, // Attempted historical injection
      });

      expect(res.success).toBe(true);

      // Verify the order remains open and did not execute off-hours
      const orderDoc = await PaperOrderModel.findOne({ userId, symbol: 'AAPL', status: 'open' });
      expect(orderDoc).not.toBeNull();
      expect(orderDoc?.status).toBe('open');

      // Now attempt an open order sweep passing off-hours and weekend referenceDate
      await evaluateUserOpenOrders(userId, undefined, { AAPL: 140 }, {
        allowOffHours: true,
        referenceDate: weekendDate,
        quoteTimestamps: { AAPL: weekendDate.getTime() },
      });

      // In production mode, off-hours and referenceDate overrides are ignored, so resting order remains open
      const refreshed = await PaperOrderModel.findById(orderDoc?._id);
      expect(refreshed?.status).toBe('open');

      const trades = await PaperTradeModel.find({ userId, symbol: 'AAPL' });
      expect(trades.length).toBe(0);
    } finally {
      Object.defineProperty(process.env, 'NODE_ENV', { value: originalEnv, configurable: true, writable: true, enumerable: true });
    }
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
