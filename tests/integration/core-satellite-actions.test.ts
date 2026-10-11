import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { resolve } from 'node:path';

vi.mock('server-only', () => ({}));
vi.mock('../../lib/paper-trading/fx.ts', () => ({
  getExchangeRateQuote: async () => ({
    rate: 1,
    source: 'test',
    quoteType: 'market',
    isFallback: false,
    asOf: Date.now(),
  }),
  getExchangeRates: async () => ({ USD: 1, USDT: 1 }),
  validateObservationDate: () => ({ valid: true, date: '2026-10-10', timestamp: Date.now() }),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('../../lib/better-auth/session.ts', () => ({ getSessionUserId: async () => 'test-core-satellite-user' }));
vi.mock('../../lib/redis/ai-context-cache.ts', () => ({ invalidateAiContextCache: async () => {} }));
vi.mock('../../lib/observability/store.ts', () => ({ recordActivity: async () => {} }));

import {
  PaperAccountModel,
  PaperOrderModel,
  PaperPositionModel,
  PaperTradeModel,
  PaperEquityPointModel,
} from '../../database/models/paperTrading.model.ts';
import { connectToDatabase } from '../../database/mongoose.ts';
import { getCoreSatelliteStatus } from '../../lib/actions/paperTrading.actions.ts';

let replica: MongoMemoryReplSet;
const userId = 'test-core-satellite-user';

describe('Option C: getCoreSatelliteStatus Server Action Integration', () => {
  beforeAll(async () => {
    process.env.SKIP_BACKUP_INIT = 'true';
    process.env.MONGODB_BACKUP_GATEWAY_URL = '';
    replica = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
      binary: { version: '7.0.14', downloadDir: resolve(process.cwd(), '.cache/mongodb-binaries') },
    });
    process.env.MONGODB_URI = replica.getUri();
    await connectToDatabase();
  }, 120_000);

  afterAll(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (replica) {
      await replica.stop({ doCleanup: true, force: true });
    }
  }, 30_000);

  beforeEach(async () => {
    await PaperAccountModel.deleteMany({});
  });

  it('initializes default 70/30 core-satellite allocation on newly created account', async () => {
    // Create base account
    await PaperAccountModel.create({
      userId,
      cash: 10_000,
      startingCash: 10_000,
      resetCount: 0,
      coreBalance: 7000,
      botEquity: 3000,
      targetCoreRatio: 0.70,
      targetTacticalRatio: 0.30,
      driftBandTolerance: 0.05,
      isMacroDefensive: false,
    });

    // Provide 200 daily BTC closes in a bull market
    const dailyBtcCloses = Array.from({ length: 200 }, () => 60000);
    dailyBtcCloses.push(85000);

    const res = await getCoreSatelliteStatus(dailyBtcCloses);
    expect(res.success).toBe(true);

    if (res.success) {
      expect(res.data.coreBalance).toBe(7000);
      expect(res.data.botEquity).toBe(3000);
      expect(res.data.totalPortfolioEquity).toBe(10000);
      expect(res.data.targetCoreRatio).toBe(0.70);
      expect(res.data.targetTacticalRatio).toBe(0.30);
      expect(res.data.macroRegime.isDefensive).toBe(false);
      expect(res.data.macroRegime.currentPrice).toBe(85000);
      expect(res.data.driftAnalysis.rebalanceRequired).toBe(false);
    }
  });

  it('triggers defensive regime off-ramp when BTC is below 200-day SMA', async () => {
    await PaperAccountModel.create({
      userId,
      cash: 10_000,
      startingCash: 10_000,
      resetCount: 0,
      coreBalance: 7000,
      botEquity: 3000,
    });

    // Daily closes showing bear market: SMA ~ $60,000, current = $40,000
    const dailyBtcCloses = Array.from({ length: 200 }, () => 60000);
    dailyBtcCloses.push(40000);

    const res = await getCoreSatelliteStatus(dailyBtcCloses);
    expect(res.success).toBe(true);

    if (res.success) {
      expect(res.data.macroRegime.isDefensive).toBe(true);
      expect(res.data.macroRegime.currentPrice).toBe(40000);
      expect(res.data.macroRegime.recommendedAllocation.coreYieldRatio).toBe(0.575);
      expect(res.data.macroRegime.recommendedAllocation.coreBtcRatio).toBe(0.30);
      // Rebalance is required to de-risk into cash yield
      expect(res.data.driftAnalysis.rebalanceRequired).toBe(true);
    }
  });
});
