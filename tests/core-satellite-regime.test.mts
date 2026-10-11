/**
 * Unit & Integration Tests for Option C Core-Satellite Architecture:
 * 1. 200-Day SMA Macro Regime Off-Ramp on BTC.
 * 2. Dynamic Drift Band Analysis (±5% tolerance).
 * 3. Server-side Bot Risk Config & Exposure Sandboxing.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateBtcMacroRegime,
  calculateDriftBands,
  type PortfolioHoldings,
} from '../lib/bot-trading/core-regime.ts';

import { resolveServerBotConfig } from '../lib/bot-trading/bot-config.ts';

describe('Option C: 200-Day SMA Macro Regime Filter', () => {
  test('evaluates bullish market regime when BTC > 200D SMA', () => {
    // 200 daily closes moving from $30,000 to $70,000 (SMA ~ $50,000, current = $85,000)
    const dailyCloses = Array.from({ length: 200 }, (_, i) => 30000 + i * 200);
    dailyCloses.push(85000);

    const regime = evaluateBtcMacroRegime(dailyCloses);
    assert.equal(regime.isDefensive, false);
    assert.equal(regime.currentPrice, 85000);
    assert.ok(regime.sma200 > 0 && regime.sma200 < 85000);
    assert.ok(regime.distancePct > 0);

    // Normal baseline: 60% BTC, 25% SOL, 15% USD Yield
    assert.deepEqual(regime.recommendedAllocation, {
      coreBtcRatio: 0.60,
      coreSolRatio: 0.25,
      coreYieldRatio: 0.15,
    });
  });

  test('evaluates defensive bear regime when BTC < 200D SMA', () => {
    // 200 daily closes with SMA ~ $60,000, but current price drops to $42,000
    const dailyCloses = Array.from({ length: 200 }, () => 60000);
    dailyCloses.push(42000);

    const regime = evaluateBtcMacroRegime(dailyCloses);
    assert.equal(regime.isDefensive, true);
    assert.equal(regime.currentPrice, 42000);
    assert.ok(regime.distancePct < 0);

    // Defensive off-ramp: 50% shifted into USD Yield (30% BTC, 12.5% SOL, 57.5% Yield)
    assert.deepEqual(regime.recommendedAllocation, {
      coreBtcRatio: 0.30,
      coreSolRatio: 0.125,
      coreYieldRatio: 0.575,
    });
  });

  test('handles empty or short history safely without throwing', () => {
    const emptyRegime = evaluateBtcMacroRegime([]);
    assert.equal(emptyRegime.isDefensive, false);
    assert.equal(emptyRegime.currentPrice, 0);

    const shortRegime = evaluateBtcMacroRegime([50000, 52000, 54000]);
    assert.equal(shortRegime.isDefensive, false);
    assert.equal(shortRegime.currentPrice, 54000);
  });
});

describe('Option C: Dynamic Drift Band Calculator (±5% Tolerance)', () => {
  test('confirms no rebalance required when holdings are within ±5% target bands', () => {
    // Perfectly balanced $10,000 portfolio:
    // Core (70%): $4,200 BTC, $1,750 SOL, $1,050 Yield
    // Tactical (30%): $3,000
    const holdings: PortfolioHoldings = {
      btcUsd: 4200,
      solUsd: 1750,
      yieldUsd: 1050,
      tacticalUsd: 3000,
    };

    const analysis = calculateDriftBands(holdings, false, 0.05);
    assert.equal(analysis.totalEquity, 10000);
    assert.equal(analysis.coreEquity, 7000);
    assert.equal(analysis.tacticalEquity, 3000);
    assert.equal(analysis.rebalanceRequired, false);
    assert.equal(analysis.driftTriggers.length, 0);

    // Verify weights
    assert.equal(analysis.actualWeights.coreRatio, 0.70);
    assert.equal(analysis.actualWeights.tacticalRatio, 0.30);
    assert.equal(analysis.actualWeights.btcSleeveRatio, 0.60);
    assert.equal(analysis.actualWeights.solSleeveRatio, 0.25);
    assert.equal(analysis.actualWeights.yieldSleeveRatio, 0.15);
  });

  test('detects sleeve drift when tactical bot equity expands beyond +5% band', () => {
    // Tactical bot has outlier runs, expanding to $4,500 while core is $7,000 (Total $11,500)
    // Tactical ratio = 4,500 / 11,500 = 39.1% (Target: 30% ± 5% -> upper limit is 35%)
    const holdings: PortfolioHoldings = {
      btcUsd: 4200,
      solUsd: 1750,
      yieldUsd: 1050,
      tacticalUsd: 4500,
    };

    const analysis = calculateDriftBands(holdings, false, 0.05);
    assert.equal(analysis.rebalanceRequired, true);
    assert.ok(analysis.driftTriggers.some((t) => t.includes('Core/Tactical sleeve drift')));
    assert.equal(analysis.targetHoldings.tacticalUsd, 11500 * 0.30);
  });

  test('detects intra-core asset drift when SOL surges beyond +5% target band', () => {
    // SOL runs 3x, growing from $1,750 to $4,000
    // Total core = $4,200 + $4,000 + $1,050 = $9,250
    // SOL weight in core = 4,000 / 9,250 = 43.2% (Target: 25% ± 5% -> upper limit is 30%)
    const holdings: PortfolioHoldings = {
      btcUsd: 4200,
      solUsd: 4000,
      yieldUsd: 1050,
      tacticalUsd: 3000,
    };

    const analysis = calculateDriftBands(holdings, false, 0.05);
    assert.equal(analysis.rebalanceRequired, true);
    assert.ok(analysis.driftTriggers.some((t) => t.includes('SOL core drift')));
  });

  test('calculates defensive targets when macro off-ramp is active', () => {
    const holdings: PortfolioHoldings = {
      btcUsd: 4200,
      solUsd: 1750,
      yieldUsd: 1050,
      tacticalUsd: 3000,
    };

    // When defensive = true, target holdings inside core adjust to 30% BTC, 12.5% SOL, 57.5% Yield
    const analysis = calculateDriftBands(holdings, true, 0.05);
    assert.equal(analysis.rebalanceRequired, true);
    assert.equal(analysis.targetHoldings.btcUsd, 7000 * 0.30); // $2,100
    assert.equal(analysis.targetHoldings.solUsd, 7000 * 0.125); // $875
    assert.equal(analysis.targetHoldings.yieldUsd, 7000 * 0.575); // $4,025
  });
});

describe('Option C: Server-Side Bot Config & Risk Sandbox', () => {
  test('resolves freqtrade-tactical-v3 with sandboxed $750/$3,000 risk limits', () => {
    const config = resolveServerBotConfig('freqtrade-tactical-v3');
    assert.ok(config !== null);
    assert.equal(config.botId, 'freqtrade-tactical-v3');
    assert.equal(config.maxOrderNotional, 750);
    assert.equal(config.maxAggregateExposure, 3000);
    assert.equal(config.maxOpenPositions, 4);
    assert.equal(config.allowEntries, true);
  });

  test('rejects unauthorized or unknown bot identities', () => {
    const config = resolveServerBotConfig('unauthorized-external-bot');
    assert.equal(config, null);
  });
});
