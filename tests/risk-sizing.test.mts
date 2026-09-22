import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateRiskSize } from '../lib/paper-trading/risk-sizing.ts';
import { computeFillPrice } from '../lib/paper-trading/engine.ts';

test('sizes a long stock from a dollar risk budget including round-trip fees', () => {
  const result = calculateRiskSize({
    mode: 'risk_dollars', value: 1_500, equityUsd: 100_000,
    entryPriceNative: 118, stopPriceNative: 112, fxRate: 1,
    assetType: 'stock', side: 'buy', buyingPowerUsd: 200_000,
  });
  assert.ok(result);
  assert.equal(result.quantity, 249);
  assert.equal(result.plannedRiskUsd, 1_496);
  assert.equal(result.affordable, true);
});

test('uses account equity for percent risk and supports short positions', () => {
  const result = calculateRiskSize({
    mode: 'risk_percent', value: 1, equityUsd: 50_000,
    entryPriceNative: 100, stopPriceNative: 105, fxRate: 1,
    assetType: 'stock', side: 'sell', buyingPowerUsd: 100_000,
  });
  assert.ok(result);
  assert.equal(result.riskBudgetUsd, 500);
  assert.equal(result.quantity, 99);
});

test('converts native price risk through FX and retains crypto precision', () => {
  const result = calculateRiskSize({
    mode: 'risk_dollars', value: 102, equityUsd: 20_000,
    entryPriceNative: 1_000, stopPriceNative: 900, fxRate: 0.5,
    assetType: 'crypto', side: 'buy', buyingPowerUsd: 20_000,
  });
  assert.ok(result);
  assert.equal(result.quantity, 2);
  assert.equal(result.plannedRiskUsd, 102);
});

test('rejects invalid stops and reports insufficient buying power', () => {
  assert.equal(calculateRiskSize({
    mode: 'risk_dollars', value: 100, equityUsd: 10_000,
    entryPriceNative: 100, stopPriceNative: 101, fxRate: 1,
    assetType: 'stock', side: 'buy', buyingPowerUsd: 10_000,
  }), null);

  const result = calculateRiskSize({
    mode: 'risk_dollars', value: 1_000, equityUsd: 10_000,
    entryPriceNative: 100, stopPriceNative: 99, fxRate: 1,
    assetType: 'stock', side: 'buy', buyingPowerUsd: 100,
  });
  assert.ok(result);
  assert.equal(result.affordable, false);
});

test('rejects a percentage risk budget above total account equity', () => {
  assert.equal(calculateRiskSize({
    mode: 'risk_percent', value: 100.01, equityUsd: 10_000,
    entryPriceNative: 100, stopPriceNative: 90, fxRate: 1,
    assetType: 'stock', side: 'buy', buyingPowerUsd: 100_000,
  }), null);
});

test('market risk sizing includes the same adverse fill slippage used by execution', () => {
  const entry = computeFillPrice('buy', 'market', 100);
  const result = calculateRiskSize({
    mode: 'risk_dollars', value: 1_002, equityUsd: 100_000,
    entryPriceNative: entry, stopPriceNative: 95, fxRate: 1,
    assetType: 'stock', side: 'buy', buyingPowerUsd: 200_000,
  });
  assert.ok(result);
  assert.equal(entry, 100.05);
  assert.ok(result.plannedRiskUsd <= result.riskBudgetUsd);
  assert.equal(result.quantity, 198);
});
