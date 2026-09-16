import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicTraderId, normalizePublicTraderId, PUBLIC_TRADER_ID_PATTERN } from '../lib/trader-profile/identity.ts';
import { computeGamifiedStats, tierForRank } from '../lib/trader-profile/gamification.ts';
import type { PortfolioSnapshot } from '../lib/paper-trading/types.ts';
import { isTraderInsigniaId, TRADER_INSIGNIAS } from '../lib/trader-profile/constants.ts';

function snapshotFixture(): PortfolioSnapshot {
  return {
    authenticated: true,
    valuation: { positions: [] },
    openOrders: [],
    recentTrades: [
      { realizedPnl: 600 },
      { realizedPnl: 400 },
      { realizedPnl: 200 },
      { realizedPnl: -100 },
    ],
    equityCurve: [],
    stats: {
      realizedTotal: 1100,
      netRealizedTotal: 1090,
      totalCommission: 10,
      winRate: 60,
      wins: 6,
      losses: 4,
      tradeCount: 10,
      bestTrade: 600,
      worstTrade: -100,
      grossProfit: 1200,
      grossLoss: 100,
      profitFactor: 12,
      avgWin: 200,
      avgLoss: -25,
    },
    drawdown: {
      maxDrawdownPercent: 2,
      maxDrawdownAmount: 2000,
      peakEquity: 100000,
      troughEquity: 98000,
      currentDrawdownPercent: 0,
    },
    todayPnl: 0,
    todayPnlPercent: 0,
    recentlyFilledOrders: [],
    fxRates: {},
  } as PortfolioSnapshot;
}

test('public trader IDs are opaque, stable-format identifiers', () => {
  const id = createPublicTraderId(() => Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  assert.match(id, PUBLIC_TRADER_ID_PATTERN);
  assert.equal(normalizePublicTraderId(id.toUpperCase()), id);
  assert.equal(normalizePublicTraderId('507f1f77bcf86cd799439011'), null);
  assert.equal(normalizePublicTraderId('trd_deadbeef'), null);
});

test('trader insignias accept only the catalog persisted by the UI', () => {
  assert.equal(TRADER_INSIGNIAS.length, 100);
  assert.equal(isTraderInsigniaId('golden-crown'), true);
  assert.equal(isTraderInsigniaId('trader-m-12'), true);
  assert.equal(isTraderInsigniaId('trader-f-99'), true);
  assert.equal(isTraderInsigniaId('trader-m-11'), false);
  assert.equal(isTraderInsigniaId('https://example.com/avatar.svg'), false);
});

test('gamification restores the original strategy profile and achievement cabinet', () => {
  const result = computeGamifiedStats({ rank: 8, totalReturnPercent: 5, snapshot: snapshotFixture() });
  assert.equal(result.playstyle.title, 'Capital Preservation Strategist');
  assert.equal(result.playstyle.attributes.precision, 60);
  assert.equal(result.badges.length, 8);
  assert.deepEqual(result.badges.map((badge) => badge.id), [
    'apex_podium', 'sharpshooter', 'aegis_shield', 'moonshot',
    'centurion', 'on_fire', 'diamond_hands', 'first_strike',
  ]);
});

test('Milestones & XP uses the original fill, win, and return progression', () => {
  const result = computeGamifiedStats({ rank: 20, totalReturnPercent: 5, snapshot: snapshotFixture() });
  assert.equal(result.xp, 3500);
  assert.equal(result.level, 4);
  assert.equal(result.xpCurrentLevel, 28);
  assert.equal(result.xpNextLevel, 1521);
  assert.equal(tierForRank(1).name, 'Apex Grandmaster');
  assert.equal(tierForRank(8).name, 'Senior Prop Trader');
  assert.equal(tierForRank(1).code, 'apex');
  assert.equal(tierForRank(101).code, 'bronze');
});

test('gamification clamps malformed legacy numbers instead of emitting NaN', () => {
  const snapshot = snapshotFixture();
  snapshot.stats!.wins = Number.NaN;
  snapshot.stats!.losses = -4;
  snapshot.stats!.tradeCount = Number.POSITIVE_INFINITY;
  snapshot.stats!.winRate = Number.NaN;
  snapshot.stats!.bestTrade = Number.NaN;
  snapshot.drawdown!.maxDrawdownPercent = Number.NaN;
  const result = computeGamifiedStats({ rank: Number.NaN, totalReturnPercent: Number.NaN, snapshot });
  assert.equal(result.tier.code, 'apex');
  assert.equal(result.xp, 980);
  assert.equal(result.performanceRating, 3275);
  assert.ok(Number.isFinite(result.xpProgressPercent));
  assert.ok(Object.values(result.playstyle.attributes).every((value) => Number.isFinite(value)));
});
