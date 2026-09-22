import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPositionEpisodes } from '../lib/paper-trading/episodes.ts';
import type { TradeDTO } from '../lib/paper-trading/types.ts';

const fill = (id: string, side: 'buy' | 'sell', quantity: number, priceNative: number, day: number, realizedPnl = 0): TradeDTO => ({
  id, symbol: 'AAPL', side, quantity, priceNative, currency: 'USD', fxPair: 'USDUSD', fxRate: 1,
  notionalNative: quantity * priceNative, notionalUsd: quantity * priceNative,
  commission: 1, realizedPnl, executedAt: `2026-01-${String(day).padStart(2, '0')}T15:00:00.000Z`,
});

test('groups additions and partial exits until flat', () => {
  const episodes = buildPositionEpisodes([
    fill('1', 'buy', 10, 100, 1), fill('2', 'buy', 5, 110, 2),
    fill('3', 'sell', 6, 120, 3, 100), fill('4', 'sell', 9, 90, 4, -120),
  ]);
  assert.equal(episodes.length, 1);
  assert.equal(episodes[0].quantity, 15);
  assert.equal(episodes[0].realizedPnlUsd, -20);
  assert.equal(episodes[0].tradeIds.length, 4);
});

test('splits a reversal into two episodes', () => {
  const trades = [fill('1', 'buy', 10, 100, 1), fill('2', 'sell', 15, 110, 2, 100), fill('3', 'buy', 5, 90, 3, 100)];
  const episodes = buildPositionEpisodes(trades);
  assert.equal(episodes.length, 2);
  assert.equal(episodes[1].direction, 'long');
  assert.equal(episodes[0].direction, 'short');
  assert.ok(Math.abs(episodes[0].feesUsd - (1 / 3 + 1)) < 1e-12);
});

test('shows R only when entry risk exists', () => {
  const entry = fill('1', 'buy', 10, 100, 1);
  entry.riskSizing = { mode: 'risk-percent', requestedRiskValue: 1, accountEquityUsd: 10_000, entryPriceNative: 100, stopPriceNative: 95, fxRate: 1, feeEstimateUsd: 2, perUnitRiskUsd: 5, plannedRiskUsd: 100, quantity: 10, notionalUsd: 1_000, initialMarginUsd: 1_000 };
  const episode = buildPositionEpisodes([entry, fill('2', 'sell', 10, 110, 2, 100)])[0];
  assert.equal(episode.rMultiple, 1);
});
