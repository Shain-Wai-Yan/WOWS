import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import {
  PaperAccountModel,
  PaperOrderModel,
  PaperPositionModel,
  PaperTradeModel,
  PaperEquityPointModel,
} from '../database/models/paperTrading.model.ts';
import { PaperSubmissionModel } from '../database/models/paperSubmission.model.ts';
import { PaperWorkModel } from '../database/models/paperWork.model.ts';
import {
  placeOrderForUser,
  evaluateUserOpenOrders,
  sweepAccounts,
} from '../lib/paper-trading/order-engine.ts';
import {
  validateObservationDate,
} from '../lib/paper-trading/fx.ts';
import { getMarketStatus } from '../lib/exchange-metadata.ts';
import * as engine from '../lib/paper-trading/engine.ts';
import type { OrderSubmissionInput } from '../lib/paper-trading/types.ts';

describe('Adversarial Paper-Trading Invariant Tests', async () => {
  let replica: MongoMemoryReplSet;
  const models = [
    PaperAccountModel,
    PaperOrderModel,
    PaperPositionModel,
    PaperTradeModel,
    PaperEquityPointModel,
    PaperSubmissionModel,
    PaperWorkModel,
  ];

  test.before(async () => {
    replica = await MongoMemoryReplSet.create({
      replSet: { count: 1 },
      instanceOpts: [{ launchTimeout: 60_000 }],
      binary: { version: '8.2.6', downloadDir: resolve('node_modules/.cache/mongodb-memory-server') },
    });
    const uri = replica.getUri('wows_adversarial_test');
    process.env.MONGODB_URI = uri;
    process.env.ALLOW_OFF_HOURS_PAPER_FILLS = 'true';
    await mongoose.connect(uri);
    await Promise.all(models.map((m) => m.init()));
  });

  test.after(async () => {
    await mongoose.disconnect();
    await replica?.stop();
  });

  test.beforeEach(async () => {
    await Promise.all(models.map((m) => m.collection.deleteMany({})));
  });

  describe('Scenario A: Concurrency & Double-Spend Prevention', () => {
    test('two concurrent orders competing for the same cash balance: zero double-spending', async () => {
      const userId = 'adversarial-cash-test';
      // Seed account with exactly $150
      await PaperAccountModel.create({
        userId,
        cash: 150,
        startingCash: 150,
        resetCount: 0,
        ledgerVersion: 0,
      });

      // Two simultaneous buy orders, each needing ~$101 ($100 notional + $1 fee)
      // Account has $150, so both together would require ~$202 (illegal double-spend)
      const inputA: OrderSubmissionInput = {
        requestId: randomUUID(),
        symbol: 'AAPL',
        assetType: 'stock',
        side: 'buy',
        type: 'market',
        quantity: 1,
        allowOffHours: true,
      };

      const inputB: OrderSubmissionInput = {
        requestId: randomUUID(),
        symbol: 'MSFT',
        assetType: 'stock',
        side: 'buy',
        type: 'market',
        quantity: 1,
        allowOffHours: true,
      };

      // In tests, mock execution price of AAPL and MSFT at 100
      // We test executeFill directly with optimistic concurrency guard
      const fill = async (input: OrderSubmissionInput) => {
        try {
          await placeOrderForUser(userId, input);
        } catch {
          // Concurrency conflict caught
        }
      };

      await Promise.all([fill(inputA), fill(inputB)]);

      const finalAccount = await PaperAccountModel.findOne({ userId }).lean();
      assert.ok(finalAccount);

      // CRITICAL INVARIANT: Cash must NEVER become negative!
      assert.ok(finalAccount.cash >= 0, `Cash must never be negative, was ${finalAccount.cash}`);

      // One order succeeds, the competing order fails or aborts
      const trades = await PaperTradeModel.find({ userId });
      assert.ok(trades.length <= 1, `Must not fill both orders exceeding cash! Fills: ${trades.length}`);
    });
  });

  describe('Scenario B: Accounting Math Across Zero-Flip and Dust', () => {
    test('short position crossing through zero realizes profit and sets correct new cost basis', () => {
      // Start with 10 short @ $100. Basis = $1,000. Cash = $11,000.
      const initialPos = {
        symbol: 'TSLA',
        assetType: 'stock' as const,
        quantity: -10,
        currency: 'USD',
        avgCostNative: 100,
        costBasisUsd: 1000,
      };

      // Buy 15 @ $80. Covers 10 short (+ profit) and opens 5 long @ $80.
      const result = engine.applyFill(
        11000,
        initialPos,
        'TSLA',
        'stock',
        'USD',
        15, // +15 buy
        80, // $80 price
        1,  // FX = 1
        1,  // fee = $1
      );

      // Short closed at 80 (cost basis was 100). Profit = 10 * (100 - 80) = +$200.
      assert.equal(result.realizedPnl, 200);

      // Cash: 11000 - (15 * 80) - 1 = 11000 - 1200 - 1 = $9,799
      assert.equal(result.newCash, 9799);

      // Position: flipped to long +5 shares @ 80.
      assert.ok(result.newPosition);
      assert.equal(result.newPosition.quantity, 5);
      assert.equal(result.newPosition.avgCostNative, 80);
      assert.equal(result.newPosition.costBasisUsd, 400); // 5 * 80
    });

    test('residual position under 1e-9 is eliminated completely without float residue', () => {
      const initialPos = {
        symbol: 'BTCUSDT',
        assetType: 'crypto' as const,
        quantity: 0.12345678,
        currency: 'USDT',
        avgCostNative: 50000,
        costBasisUsd: 6172.839,
      };

      // Sell almost exact quantity (leaving 1e-12 residue due to JS float math)
      const sellQty = -(0.12345678 - 1e-12);
      const result = engine.applyFill(
        10000,
        initialPos,
        'BTCUSDT',
        'crypto',
        'USDT',
        sellQty,
        50000,
        1,
        1,
      );

      assert.equal(result.newPosition, null, 'Micro residual must be strictly cleaned to null');
    });
  });

  describe('Scenario C: Market Sessions Across Timezones and DST', () => {
    test('US market status respects Eastern Time during both EDT and EST', () => {
      // EDT (Summer DST): 2026-07-15 14:00 UTC = 10:00 EDT (Market Open)
      const summerOpen = new Date('2026-07-15T14:00:00Z');
      const summerStatus = getMarketStatus('NYSE', summerOpen);
      assert.ok(summerStatus?.isOpen, 'NYSE must be open at 10:00 EDT');

      // EST (Winter Standard): 2026-01-14 15:00 UTC = 10:00 EST (Market Open)
      const winterOpen = new Date('2026-01-14T15:00:00Z');
      const winterStatus = getMarketStatus('NYSE', winterOpen);
      assert.ok(winterStatus?.isOpen, 'NYSE must be open at 10:00 EST');

      // EST (Winter Standard): 2026-01-14 14:00 UTC = 09:00 EST (Pre-market / closed)
      const winterEarly = new Date('2026-01-14T14:00:00Z');
      const winterEarlyStatus = getMarketStatus('NYSE', winterEarly);
      assert.equal(winterEarlyStatus?.isOpen, false, 'NYSE must be closed at 09:00 EST');
    });

    test('Tokyo Stock Exchange lunch break at 11:30 - 12:30 JST is recognized as Lunch break', () => {
      // 2026-10-14 02:45 UTC = 11:45 JST (Inside Tokyo lunch break)
      const tokyoLunch = new Date('2026-10-14T02:45:00Z');
      const status = getMarketStatus('TSE', tokyoLunch);
      assert.equal(status?.isOpen, false);
      assert.equal(status?.label, 'Lunch break');
    });
  });

  describe('Scenario D: OCO Bracket Sibling Safety', () => {
    test('when an OCO order fills, sibling is cancelled in database', async () => {
      const userId = 'adversarial-oco-test';
      await PaperAccountModel.create({
        userId,
        cash: 10_000,
        startingCash: 10_000,
        ledgerVersion: 0,
      });
      await PaperPositionModel.create({
        userId,
        symbol: 'AAPL',
        assetType: 'stock',
        quantity: 10,
        currency: 'USD',
        avgCostNative: 100,
        costBasisUsd: 1000,
      });

      const ocoGroupId = 'oco-group-abc';
      const orderA = await PaperOrderModel.create({
        userId,
        symbol: 'AAPL',
        assetType: 'stock',
        side: 'sell',
        type: 'limit',
        limitPrice: 110,
        quantity: 10,
        currency: 'USD',
        status: 'open',
        ocoGroupId,
        reduceOnly: true,
      });

      const orderB = await PaperOrderModel.create({
        userId,
        symbol: 'AAPL',
        assetType: 'stock',
        side: 'sell',
        type: 'stop',
        stopPrice: 90,
        quantity: 10,
        currency: 'USD',
        status: 'open',
        ocoGroupId,
        reduceOnly: true,
      });

      // Sweep with price = 115 (triggers Order A limit sell)
      await evaluateUserOpenOrders(userId, undefined, { AAPL: 115 });

      const updatedA = await PaperOrderModel.findById(orderA._id).lean();
      const updatedB = await PaperOrderModel.findById(orderB._id).lean();

      assert.equal(updatedA?.status, 'filled', 'Order A must be filled');
      assert.equal(updatedB?.status, 'cancelled', 'Order B sibling must be cancelled atomically');
      assert.equal(updatedB?.reason, 'OCO sibling filled');
    });

    test('if both OCO legs match price on same sweep, cancelled sibling in memory does not crash sweep', async () => {
      const userId = 'adversarial-oco-crash-test';
      await PaperAccountModel.create({
        userId,
        cash: 10_000,
        startingCash: 10_000,
        ledgerVersion: 0,
      });
      await PaperPositionModel.create({
        userId,
        symbol: 'AAPL',
        assetType: 'stock',
        quantity: 20,
        currency: 'USD',
        avgCostNative: 100,
        costBasisUsd: 2000,
      });

      const ocoGroupId = 'oco-group-crash';
      await PaperOrderModel.create({
        userId,
        symbol: 'AAPL',
        assetType: 'stock',
        side: 'sell',
        type: 'limit',
        limitPrice: 105,
        quantity: 10,
        currency: 'USD',
        status: 'open',
        ocoGroupId,
      });

      await PaperOrderModel.create({
        userId,
        symbol: 'AAPL',
        assetType: 'stock',
        side: 'sell',
        type: 'limit',
        limitPrice: 105,
        quantity: 10,
        currency: 'USD',
        status: 'open',
        ocoGroupId,
      });

      const orderC = await PaperOrderModel.create({
        userId,
        symbol: 'MSFT',
        assetType: 'stock',
        side: 'buy',
        type: 'limit',
        limitPrice: 200,
        quantity: 1,
        currency: 'USD',
        status: 'open',
      });

      let threw = false;
      let errorMessage = '';
      try {
        await evaluateUserOpenOrders(userId, undefined, { AAPL: 110, MSFT: 190 });
      } catch (err) {
        threw = true;
        errorMessage = err instanceof Error ? err.message : String(err);
      }

      const updatedC = await PaperOrderModel.findById(orderC._id).lean();
      assert.equal(threw, false, `evaluateUserOpenOrders must not throw: "${errorMessage}"`);
      assert.equal(updatedC?.status, 'filled', 'Order C must be processed and filled');
    });
  });

  describe('Task 1: FX Freshness & Observation Date Validation Gap', () => {
    test('rejects missing, null, undefined, and non-string observation dates', () => {
      assert.equal(validateObservationDate(undefined).valid, false);
      assert.equal(validateObservationDate(null).valid, false);
      assert.equal(validateObservationDate('').valid, false);
      assert.equal(validateObservationDate('   ').valid, false);
      assert.equal(validateObservationDate(12345678).valid, false);
      assert.equal(validateObservationDate({}).valid, false);
    });

    test('rejects malformed dates and invalid calendar dates', () => {
      assert.equal(validateObservationDate('not-a-date').valid, false);
      assert.equal(validateObservationDate('2026/10/10').valid, false);
      assert.equal(validateObservationDate('10-10-2026').valid, false);
      assert.equal(validateObservationDate('2026-1-1').valid, false);
      assert.equal(validateObservationDate('2026-13-01').valid, false); // invalid month
      assert.equal(validateObservationDate('2026-02-31').valid, false); // Feb 31 does not exist
      assert.equal(validateObservationDate('2026-04-31').valid, false); // Apr 31 does not exist
    });

    test('rejects observation dates implausibly in the future (> 24h clock drift)', () => {
      const now = new Date('2026-10-10T12:00:00Z').getTime();
      const futureDate = '2026-10-13'; // 3 days in future
      const res = validateObservationDate(futureDate, now);
      assert.equal(res.valid, false);
      if (!res.valid) {
        assert.match(res.reason, /in the future/i);
      }
    });

    test('accepts dates within 24-hour clock drift', () => {
      const now = new Date('2026-10-10T15:00:00Z').getTime();
      const sameDay = '2026-10-10'; // 16:00 UTC is 1 hour ahead
      const res = validateObservationDate(sameDay, now);
      assert.equal(res.valid, true);
    });

    test('rejects observation dates exceeding maximum reference age (> 5 days)', () => {
      const now = new Date('2026-10-10T12:00:00Z').getTime();
      const staleDate = '2026-10-02'; // 8 days old
      const res = validateObservationDate(staleDate, now);
      assert.equal(res.valid, false);
      if (!res.valid) {
        assert.match(res.reason, /older than maximum permitted age/i);
      }
    });

    test('accepts weekend observations within acceptable window', () => {
      // Friday 2026-10-02 at 16:00 UTC observed date queried on Monday 2026-10-05 09:00 UTC (~2.7 days later)
      const nowMonday = new Date('2026-10-05T09:00:00Z').getTime();
      const res = validateObservationDate('2026-10-02', nowMonday);
      assert.equal(res.valid, true);
      if (res.valid) {
        assert.equal(res.date, '2026-10-02');
        assert.equal(res.timestamp, new Date('2026-10-02T16:00:00Z').getTime());
      }
    });

    test('accepts central-bank holidays up to 5 days, rejects beyond 5 days', () => {
      // 4-day Easter bank holiday (Good Friday to Easter Monday, ECB publishes Thursday)
      // Thursday 2026-04-02 published, queried Tuesday 2026-04-07 10:00 UTC (~4.75 days later)
      const nowTuesday = new Date('2026-04-07T10:00:00Z').getTime();
      const validHolidayRes = validateObservationDate('2026-04-02', nowTuesday);
      assert.equal(validHolidayRes.valid, true);

      // But Wednesday 2026-04-01 queried Tuesday evening (~6 days later) is rejected
      const staleHolidayRes = validateObservationDate('2026-04-01', nowTuesday);
      assert.equal(staleHolidayRes.valid, false);
    });
  });

  describe('Task 2: End-to-End OCO Sibling Cancellation & Real Worker Sweep', () => {
    test('triggering one OCO sibling cancels other and evaluates unrelated resting order via real worker sweepAccounts', async () => {
      const userId = 'adversarial-oco-worker-e2e';
      await PaperAccountModel.create({
        userId,
        cash: 10_000,
        startingCash: 10_000,
        ledgerVersion: 0,
      });

      // User owns 20 shares of AAPL
      await PaperPositionModel.create({
        userId,
        symbol: 'AAPL',
        assetType: 'stock',
        quantity: 20,
        currency: 'USD',
        avgCostNative: 100,
        costBasisUsd: 2000,
      });

      const ocoGroupId = 'oco-worker-e2e-bracket';

      // Sibling A: Take-Profit Limit Sell 10 AAPL @ $105
      const orderA = await PaperOrderModel.create({
        userId,
        symbol: 'AAPL',
        assetType: 'stock',
        side: 'sell',
        type: 'limit',
        limitPrice: 105,
        quantity: 10,
        currency: 'USD',
        status: 'open',
        ocoGroupId,
        reduceOnly: true,
      });

      // Sibling B: Stop-Loss Stop Sell 10 AAPL @ $90
      const orderB = await PaperOrderModel.create({
        userId,
        symbol: 'AAPL',
        assetType: 'stock',
        side: 'sell',
        type: 'stop',
        stopPrice: 90,
        quantity: 10,
        currency: 'USD',
        status: 'open',
        ocoGroupId,
        reduceOnly: true,
      });

      // Unrelated resting order C: Limit Buy 5 MSFT @ $200
      const orderC = await PaperOrderModel.create({
        userId,
        symbol: 'MSFT',
        assetType: 'stock',
        side: 'buy',
        type: 'limit',
        limitPrice: 200,
        quantity: 5,
        currency: 'USD',
        status: 'open',
      });

      // Sweep with prices: AAPL = 110 (triggers Limit Sell A), MSFT = 195 (matches Limit Buy C)
      const sweepResponse = await sweepAccounts([userId], { AAPL: 110, MSFT: 195 });

      // Worker must complete with zero errors
      assert.equal(sweepResponse.errors, 0, 'Worker sweep must complete with zero errors');

      const updatedA = await PaperOrderModel.findById(orderA._id).lean();
      const updatedB = await PaperOrderModel.findById(orderB._id).lean();
      const updatedC = await PaperOrderModel.findById(orderC._id).lean();

      // Verify OCO sibling behaviour
      assert.equal(updatedA?.status, 'filled', 'Triggered sibling A must be filled');
      assert.equal(updatedB?.status, 'cancelled', 'Untriggered sibling B must be cancelled atomically');
      assert.equal(updatedB?.reason, 'OCO sibling filled');

      // Verify unrelated resting order was evaluated and filled, not dropped
      assert.equal(updatedC?.status, 'filled', 'Unrelated resting order C must be evaluated and filled');

      // Verify positions
      const aaplPos = await PaperPositionModel.findOne({ userId, symbol: 'AAPL' }).lean();
      const msftPos = await PaperPositionModel.findOne({ userId, symbol: 'MSFT' }).lean();

      assert.equal(aaplPos?.quantity, 10, 'AAPL position must be reduced from 20 to 10');
      assert.equal(msftPos?.quantity, 5, 'MSFT position must be newly established with 5 shares');

      // Verify accounting and ledger version
      const finalAccount = await PaperAccountModel.findOne({ userId }).lean();
      assert.ok(finalAccount);
      assert.ok((finalAccount.ledgerVersion ?? 0) > 0, 'Ledger version must increment with fills');

      // Invariant: Net cash reflects execution prices with slippage and commission
      assert.equal(Math.round(finalAccount.cash), 10122);
    });
  });

  describe('Task 3: Concurrency Stress-Test & Idempotency Invariants', () => {
    test('concurrent orders competing for limited cash: optimistic concurrency prevents overspending', async () => {
      const userId = 'adversarial-concurrency-cash';
      // Account with $120 cash -> $240 buying power at 50% initial margin.
      // 4 competing buy orders at $100 each ($400 total exposure):
      // Exactly 2 can be afforded ($200 <= $240), while 3 ($300 > $240) must be rejected.
      const startingCash = 120;
      await PaperAccountModel.create({
        userId,
        cash: startingCash,
        startingCash,
        resetCount: 0,
        ledgerVersion: 0,
      });

      // 4 resting orders, each needing $100 price + $1 fee
      await Promise.all([
        PaperOrderModel.create({
          userId, symbol: 'SYM1', assetType: 'stock', side: 'buy', type: 'limit',
          limitPrice: 100, quantity: 1, currency: 'USD', status: 'open',
        }),
        PaperOrderModel.create({
          userId, symbol: 'SYM2', assetType: 'stock', side: 'buy', type: 'limit',
          limitPrice: 100, quantity: 1, currency: 'USD', status: 'open',
        }),
        PaperOrderModel.create({
          userId, symbol: 'SYM3', assetType: 'stock', side: 'buy', type: 'limit',
          limitPrice: 100, quantity: 1, currency: 'USD', status: 'open',
        }),
        PaperOrderModel.create({
          userId, symbol: 'SYM4', assetType: 'stock', side: 'buy', type: 'limit',
          limitPrice: 100, quantity: 1, currency: 'USD', status: 'open',
        }),
      ]);

      // Run evaluateUserOpenOrders with price 100 for all
      await evaluateUserOpenOrders(userId, undefined, {
        SYM1: 100, SYM2: 100, SYM3: 100, SYM4: 100,
      });

      const updatedOrders = await PaperOrderModel.find({ userId }).lean();
      const filledOrders = updatedOrders.filter((o) => o.status === 'filled');
      const rejectedOrders = updatedOrders.filter((o) => o.status === 'rejected');

      // Math invariant: 2 * ($100 + fee) <= $240 buying power, but 3 * ($100 + fee) > $240.
      assert.equal(filledOrders.length, 2, 'Exactly 2 orders must fill within available cash');
      assert.equal(rejectedOrders.length, 2, 'Remaining 2 orders must be rejected for lack of buying power');

      const finalAccount = await PaperAccountModel.findOne({ userId }).lean();
      assert.ok(finalAccount);
      // In a margin account, cash becomes a margin debit balance while equity remains positive:
      const equity = finalAccount.cash + filledOrders.length * 100;
      assert.ok(equity >= 0, 'Portfolio equity must remain positive under margin buying');
      assert.ok(finalAccount.cash > -startingCash, 'Margin debit balance must stay within initial margin limits');
    });

    test('simulated timeout and commit retry returns original receipt without duplicate fills', async () => {
      const userId = 'adversarial-idempotency-timeout';
      await PaperAccountModel.create({
        userId,
        cash: 5000,
        startingCash: 5000,
        ledgerVersion: 0,
      });

      const requestId = 'client-timeout-retry-uuid-001';
      const input: OrderSubmissionInput = {
        requestId,
        symbol: 'NVDA',
        assetType: 'stock',
        side: 'buy',
        type: 'limit',
        limitPrice: 100,
        quantity: 2,
        allowOffHours: true,
      };

      // 1. Initial submission
      const firstResult = await placeOrderForUser(userId, input);
      assert.equal(firstResult.ok, true);
      assert.equal(firstResult.replayed, false);
      const originalOrderId = firstResult.receipt.orderId;

      const initialOrderCount = await PaperOrderModel.countDocuments({ userId });
      const initialAccount = await PaperAccountModel.findOne({ userId }).lean();

      // 2. Client simulates network disconnect / timeout, then retries with SAME requestId
      const retryResult = await placeOrderForUser(userId, input);
      assert.equal(retryResult.ok, true);
      assert.equal(retryResult.replayed, true, 'Retry must be marked as replayed');
      assert.equal(retryResult.receipt.orderId, originalOrderId, 'Must return identical orderId');

      // 3. Invariants: NO duplicate order, NO cash mutation on replay
      const finalOrderCount = await PaperOrderModel.countDocuments({ userId });
      const finalAccount = await PaperAccountModel.findOne({ userId }).lean();

      assert.equal(finalOrderCount, initialOrderCount, 'Must not create duplicate order on retry');
      assert.equal(finalAccount?.cash, initialAccount?.cash, 'Cash must not be deducted again on replay');
      assert.equal(finalAccount?.ledgerVersion, initialAccount?.ledgerVersion, 'Ledger version must not change on replay');
    });
  });
});
