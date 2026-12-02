import { describe, it, expect, vi } from 'vitest';
import {
  evaluateBtcMacroRegime,
  calculateDriftBands,
  syncAccountCoreRegime,
  type PortfolioHoldings,
} from '../lib/bot-trading/core-regime';

const persistence = vi.hoisted(() => ({ save: vi.fn(), permit: vi.fn() }));
vi.mock('../database/mongoose.ts', () => ({ connectToDatabase: vi.fn() }));
vi.mock('../database/models/paperTrading.model.ts', () => ({
  PaperAccountModel: { findOne: async () => ({ save: persistence.save }) },
  PaperPositionModel: { find: () => ({ lean: async () => [] }) },
}));
vi.mock('../database/backup-gate.ts', () => ({ withWritePermit: persistence.permit }));

it('saves under a write permit and propagates a blocked permit to its caller', async () => {
  const inputs = { regime: evaluateBtcMacroRegime([]), spotPrices: { btc: 1, sol: 1 } };
  persistence.permit.mockImplementationOnce(async (_: string, write: () => Promise<unknown>) => write());
  await syncAccountCoreRegime('account', false, inputs);
  expect(persistence.permit).toHaveBeenCalledWith('bot.core-regime', expect.any(Function));
  expect(persistence.save).toHaveBeenCalledTimes(1);

  const blocked = Object.assign(new Error('maintenance'), { code: 'BACKUP_MAINTENANCE' });
  persistence.permit.mockRejectedValueOnce(blocked);
  await expect(syncAccountCoreRegime('account', false, inputs)).rejects.toBe(blocked);
  expect(persistence.save).toHaveBeenCalledTimes(1);
});

describe('Core Sleeve Macro Regime & Drift Band Engine', () => {
  describe('evaluateBtcMacroRegime', () => {
    it('identifies bullish regime when price is above 200-day SMA', () => {
      // 200 days with average around 60,000, latest price 75,000
      const closes = Array.from({ length: 200 }, () => 60000);
      closes[199] = 75000;

      const status = evaluateBtcMacroRegime(closes);
      expect(status.isDefensive).toBe(false);
      expect(status.currentPrice).toBe(75000);
      expect(status.distancePct).toBeGreaterThan(0);
      expect(status.recommendedAllocation.coreBtcRatio).toBe(0.60);
      expect(status.recommendedAllocation.coreSolRatio).toBe(0.25);
      expect(status.recommendedAllocation.coreYieldRatio).toBe(0.15);
    });

    it('triggers defensive regime when price drops below 200-day SMA', () => {
      // 200 days with average around 80,000, latest price 65,000
      const closes = Array.from({ length: 200 }, () => 80000);
      closes[199] = 65000;

      const status = evaluateBtcMacroRegime(closes);
      expect(status.isDefensive).toBe(true);
      expect(status.currentPrice).toBe(65000);
      expect(status.distancePct).toBeLessThan(0);
      // Defensive shifts 50% of risk assets into USD Yield
      expect(status.recommendedAllocation.coreBtcRatio).toBe(0.30);
      expect(status.recommendedAllocation.coreSolRatio).toBe(0.125);
      expect(status.recommendedAllocation.coreYieldRatio).toBe(0.575);
    });

    it('handles empty data gracefully without throwing', () => {
      const status = evaluateBtcMacroRegime([]);
      expect(status.isDefensive).toBe(false);
      expect(status.currentPrice).toBe(0);
    });
  });

  describe('calculateDriftBands', () => {
    it('returns rebalanceRequired: false when portfolio is within +-5% tolerance', () => {
      // Balanced $10,000 portfolio: $7k Core (4.2k BTC, 1.75k SOL, 1.05k Yield) / $3k Tactical
      const holdings: PortfolioHoldings = {
        btcUsd: 4200,
        solUsd: 1750,
        yieldUsd: 1050,
        tacticalUsd: 3000,
      };

      const analysis = calculateDriftBands(holdings, false, 0.05);
      expect(analysis.totalEquity).toBe(10000);
      expect(analysis.coreEquity).toBe(7000);
      expect(analysis.actualWeights.coreRatio).toBeCloseTo(0.70, 2);
      expect(analysis.actualWeights.tacticalRatio).toBeCloseTo(0.30, 2);
      expect(analysis.rebalanceRequired).toBe(false);
      expect(analysis.driftTriggers).toHaveLength(0);
    });

    it('triggers rebalance when Core/Tactical sleeve drifts beyond +-5%', () => {
      // Tactical grew from $3,000 to $4,500 (39% of portfolio vs 30% target)
      const holdings: PortfolioHoldings = {
        btcUsd: 4200,
        solUsd: 1750,
        yieldUsd: 1050,
        tacticalUsd: 4500, // Total = 11,500. Tactical = 39.1% (Breaches 30% +- 5%)
      };

      const analysis = calculateDriftBands(holdings, false, 0.05);
      expect(analysis.rebalanceRequired).toBe(true);
      expect(analysis.driftTriggers.some(t => t.includes('Core/Tactical sleeve drift'))).toBe(true);
      expect(analysis.targetHoldings.tacticalUsd).toBeCloseTo(11500 * 0.30, 1);
    });

    it('triggers rebalance when intra-core asset weight drifts beyond +-5%', () => {
      // SOL surged while BTC stayed flat, skewing intra-core ratio
      const holdings: PortfolioHoldings = {
        btcUsd: 2500, // 35.7% of core (target 60% -> breach)
        solUsd: 3450, // 49.3% of core (target 25% -> breach)
        yieldUsd: 1050,
        tacticalUsd: 3000,
      };

      const analysis = calculateDriftBands(holdings, false, 0.05);
      expect(analysis.rebalanceRequired).toBe(true);
      expect(analysis.driftTriggers.some(t => t.includes('BTC core drift'))).toBe(true);
      expect(analysis.driftTriggers.some(t => t.includes('SOL core drift'))).toBe(true);
    });

    it('applies defensive allocations when isDefensive is true', () => {
      const holdings: PortfolioHoldings = {
        btcUsd: 4200,
        solUsd: 1750,
        yieldUsd: 1050,
        tacticalUsd: 3000,
      };

      const analysis = calculateDriftBands(holdings, true, 0.05);
      // In defensive mode, target BTC is 30% (vs actual 60%), target Yield is 57.5% (vs actual 15%)
      expect(analysis.rebalanceRequired).toBe(true);
      expect(analysis.targetHoldings.btcUsd).toBeCloseTo(7000 * 0.30, 1);
      expect(analysis.targetHoldings.yieldUsd).toBeCloseTo(7000 * 0.575, 1);
    });
  });
});
