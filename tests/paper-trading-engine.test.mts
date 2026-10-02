/**
 * The paper-trading engine decides what a trade cost, what a position is worth,
 * and whether an account gets liquidated. It has had no tests at all — this is
 * the surface `docs/ARCHITECTURE.md` names as the largest untested one in the
 * app, and it is about to be refactored underneath.
 *
 * Two jobs here. The first half pins down behaviour that already exists, so the
 * cron rescoping and retention rewrite have something to fail against. The
 * second half covers the new pure functions, and leans on the cases that
 * actually broke: an account where every trade lost, an account that has never
 * lost, and an idle account being sampled too often.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  applyFill,
  canAfford,
  computeDrawdown,
  computeFillPrice,
  computeStats,
  computeStatsFromTotals,
  downsampleEquitySeries,
  normalizeNote,
  shouldFill,
  shouldRecordEquityPoint,
  todayPnl,
  utcDayKey,
  valuePortfolio,
  COMMISSION,
  SLIPPAGE_BPS,
  STARTING_CASH,
  TRADE_NOTE_MAX_LENGTH,
  canonicalPaperSymbol,
  type PositionState,
} from '../lib/paper-trading/engine.ts';
import {
  currencyForSymbol,
  normalizeCurrencyUnit,
  normalizeLegacyPrice,
  normalizeQuote,
} from '../lib/paper-trading/currency.ts';
import { toYahooCrypto } from '../lib/paper-trading/pricing.ts';

const long = (quantity: number, avgCost: number): PositionState => ({
  symbol: 'AAPL',
  assetType: 'stock',
  quantity,
  avgCost,
});

describe('quote currency normalization', () => {
  test('converts London pence into GBP before FX', () => {
    assert.deepEqual(normalizeQuote(11_970, 'GBp'), {
      priceNative: 119.7,
      quoteCurrency: 'GBp',
      accountingCurrency: 'GBP',
      minorUnitFactor: 100,
    });
  });

  test('leaves major-unit currencies unchanged', () => {
    assert.deepEqual(normalizeQuote(8_993, 'JPY'), {
      priceNative: 8_993,
      quoteCurrency: 'JPY',
      accountingCurrency: 'JPY',
      minorUnitFactor: 1,
    });
    assert.deepEqual(normalizeCurrencyUnit('GBP'), {
      quoteCurrency: 'GBP',
      accountingCurrency: 'GBP',
      minorUnitFactor: 1,
    });
  });

  test('maps international symbols to their ledger currencies', () => {
    assert.equal(currencyForSymbol('7203.T'), 'JPY');
    assert.equal(currencyForSymbol('VOD.L'), 'GBP');
    assert.equal(currencyForSymbol('RELIANCE.NS'), 'INR');
    assert.equal(currencyForSymbol('CPALL.BK'), 'THB');
    assert.equal(currencyForSymbol('BTC-USD', 'crypto'), 'USD');
  });

  test('normalizes legacy minor-unit prices exactly once', () => {
    assert.equal(normalizeLegacyPrice('VOD.L', 11_970), 119.7);
    assert.equal(normalizeLegacyPrice('7203.T', 8_993), 8_993);
  });
});

// ── Existing behaviour: regression baseline ──────────────────────────────────

describe('computeFillPrice', () => {
  // A base of 1000 makes the 5bp slippage exactly $0.50, so these assert the
  // direction and the base price without also asserting how round2 breaks a
  // half-cent tie.
  const SLIP_AT_1000 = (SLIPPAGE_BPS / 10_000) * 1000; // 0.5

  test('buys pay up and sells receive less', () => {
    assert.equal(computeFillPrice('buy', 'market', 1000), 1000 + SLIP_AT_1000);
    assert.equal(computeFillPrice('sell', 'market', 1000), 1000 - SLIP_AT_1000);
  });

  test('a marketable limit uses the live price but never fills past its limit', () => {
    assert.equal(computeFillPrice('buy', 'limit', 900, 1000), 900.45);
    assert.equal(computeFillPrice('buy', 'limit', 999.9, 1000), 1000);
  });

  test('a triggered stop prices off the live price, not the stop', () => {
    // Deliberate: a stop becomes a market order once touched, so it fills where
    // the market is, not where the trigger sat. Pinned because the line that
    // does it reads like a mistake.
    assert.equal(computeFillPrice('sell', 'stop', 1000, undefined, 1200), 1000 - SLIP_AT_1000);
  });
});

describe('shouldFill', () => {
  test('market orders always fill', () => {
    assert.equal(shouldFill('market', 'buy', 123), true);
  });

  test('limits trigger on the favourable side only', () => {
    assert.equal(shouldFill('limit', 'buy', 99, 100), true);
    assert.equal(shouldFill('limit', 'buy', 101, 100), false);
    assert.equal(shouldFill('limit', 'sell', 101, 100), true);
    assert.equal(shouldFill('limit', 'sell', 99, 100), false);
  });

  test('stops trigger when price moves through them', () => {
    assert.equal(shouldFill('stop', 'buy', 105, undefined, 100), true);
    assert.equal(shouldFill('stop', 'buy', 95, undefined, 100), false);
    assert.equal(shouldFill('stop', 'sell', 95, undefined, 100), true);
    assert.equal(shouldFill('stop', 'sell', 105, undefined, 100), false);
  });

  test('a limit or stop order with no price never fills', () => {
    assert.equal(shouldFill('limit', 'buy', 100), false);
    assert.equal(shouldFill('stop', 'buy', 100), false);
  });
});

describe('applyFill', () => {
  test('opening a long spends cash and pays commission', () => {
    const r = applyFill(10_000, null, 'AAPL', 'stock', 10, 100);
    assert.equal(r.newCash, 10_000 - 1000 - COMMISSION);
    assert.equal(r.realizedPnl, 0);
    assert.deepEqual(r.newPosition, { symbol: 'AAPL', assetType: 'stock', quantity: 10, avgCost: 100 });
  });

  test('adding to a long weighted-averages the entry and realizes nothing', () => {
    const r = applyFill(10_000, long(10, 100), 'AAPL', 'stock', 10, 120);
    assert.equal(r.realizedPnl, 0);
    assert.equal(r.newPosition?.avgCost, 110);
    assert.equal(r.newPosition?.quantity, 20);
  });

  test('a partial close realizes only the closed quantity and leaves avgCost alone', () => {
    const r = applyFill(0, long(10, 100), 'AAPL', 'stock', -4, 130);
    assert.equal(r.realizedPnl, 120); // 4 × 30
    assert.equal(r.newPosition?.quantity, 6);
    assert.equal(r.newPosition?.avgCost, 100);
  });

  test('a full close returns no position', () => {
    const r = applyFill(0, long(10, 100), 'AAPL', 'stock', -10, 110);
    assert.equal(r.realizedPnl, 100);
    assert.equal(r.newPosition, null);
  });

  test('closing a short realizes the inverse direction', () => {
    const r = applyFill(0, long(-10, 100), 'AAPL', 'stock', 10, 90);
    assert.equal(r.realizedPnl, 100); // covered 10 lower
    assert.equal(r.newPosition, null);
  });

  test('flipping long to short realizes the close and re-bases the remainder', () => {
    // 10 long at 100, sell 15 at 120: realize 10 × 20, open 5 short at 120.
    const r = applyFill(0, long(10, 100), 'AAPL', 'stock', -15, 120);
    assert.equal(r.realizedPnl, 200);
    assert.equal(r.newPosition?.quantity, -5);
    assert.equal(r.newPosition?.avgCost, 120);
  });

  test('commission is paid on every fill regardless of side', () => {
    const buy = applyFill(1000, null, 'AAPL', 'stock', 1, 10);
    const sell = applyFill(1000, null, 'AAPL', 'stock', -1, 10);
    assert.equal(buy.newCash, 1000 - 10 - COMMISSION);
    assert.equal(sell.newCash, 1000 + 10 - COMMISSION);
  });
});

describe('multi-currency accounting', () => {
  test('a JPY fill debits USD cash using the execution FX rate', () => {
    const r = applyFill(100_000, null, '7974.T', 'stock', 'JPY', 10, 8_993, 0.0063, COMMISSION);
    assert.equal(r.newCash, 99_432.44);
    assert.equal(r.newPosition?.currency, 'JPY');
    assert.equal(r.newPosition?.avgCostNative, 8_993);
    assert.equal(r.newPosition?.costBasisUsd, 566.56);
  });

  test('partial foreign sells allocate the historical USD basis', () => {
    const opened = applyFill(100_000, null, '7974.T', 'stock', 'JPY', 10, 100, 0.01, COMMISSION);
    const closed = applyFill(opened.newCash, opened.newPosition, '7974.T', 'stock', 'JPY', -4, 130, 0.01, COMMISSION);
    assert.equal(closed.realizedPnl, 1.2);
    assert.equal(closed.newPosition?.quantity, 6);
    assert.equal(closed.newPosition?.costBasisUsd, 6);
  });

  test('a quote-currency change rebases native average cost from USD basis', () => {
    const existing = {
      symbol: 'BTCUSDT',
      assetType: 'crypto',
      quantity: 1,
      currency: 'USDT',
      avgCostNative: 100_000,
      costBasisUsd: 98_000,
    };
    const added = applyFill(200_000, existing, 'BTCUSDT', 'crypto', 'USD', 1, 101_000, 1, COMMISSION);

    assert.equal(added.newPosition?.currency, 'USD');
    assert.equal(added.newPosition?.costBasisUsd, 199_000);
    assert.equal(added.newPosition?.avgCostNative, 99_500);
  });

  test('foreign valuation reflects current FX movement separately from price', () => {
    const v = valuePortfolio(
      99_989,
      100_000,
      [{ symbol: '7974.T', assetType: 'stock', quantity: 10, currency: 'JPY', avgCostNative: 100, costBasisUsd: 10 }],
      { '7974.T': 110 },
      {},
      { JPY: 0.011 },
    );
    assert.equal(v.longMarketValue, 12.1);
    assert.equal(v.totalUnrealizedPnl, 2.1);
    assert.equal(v.equity, 100_001.1);
  });

  test('crypto valuation does not apply stablecoin FX twice to a USD market price', () => {
    const v = valuePortfolio(
      0,
      100_000,
      [{
        symbol: 'BTCUSDT',
        assetType: 'crypto',
        quantity: 1,
        currency: 'USDT',
        avgCostNative: 100_000,
        costBasisUsd: 98_000,
      }],
      // The shared crypto sweep returns BTC-USD, not BTC-USDT.
      { BTCUSDT: 100_000 },
      {},
      { USDT: 0.98 },
    );

    assert.equal(v.longMarketValue, 100_000);
    assert.equal(v.positions[0].priceUsd, 100_000);
    assert.equal(v.positions[0].priceNative, 102_040.82);
    assert.equal(v.totalUnrealizedPnl, 2_000);
  });
});

describe('canAfford', () => {
  test('closing a position works at zero buying power', () => {
    // The regression this file exists for: a fully-margined account must always
    // be able to get out. Reducing exposure frees buying power, it never needs
    // it — and the $1 commission must not be what blocks the exit.
    assert.deepEqual(canAfford('sell', 10, 100, 0, 10), { ok: true });
    assert.deepEqual(canAfford('buy', 10, 100, 0, -10), { ok: true });
  });

  test('only the portion that opens new exposure needs buying power', () => {
    // Long 10, selling 15: 10 closes (free), 5 opens a short and must be funded.
    assert.equal(canAfford('sell', 15, 100, 600, 10).ok, true);
    assert.equal(canAfford('sell', 15, 100, 400, 10).ok, false);
  });

  test('rejects an order that exceeds buying power', () => {
    const r = canAfford('buy', 10, 100, 500, 0);
    assert.equal(r.ok, false);
    assert.match(r.reason ?? '', /buying power/i);
  });

  test('rejects a non-positive quantity', () => {
    assert.equal(canAfford('buy', 0, 100, 10_000, 0).ok, false);
    assert.equal(canAfford('buy', -5, 100, 10_000, 0).ok, false);
  });

  test('the floating-point tolerance lets an exactly-affordable order through', () => {
    assert.equal(canAfford('buy', 1, 100, 100 + COMMISSION, 0).ok, true);
  });

  test('foreign orders consume buying power in USD and never default a missing FX rate', () => {
    assert.equal(canAfford('buy', 100, 1_000, 6_300, 0, 0.01).ok, true);
    assert.deepEqual(canAfford('buy', 100, 1_000, 6_300, 0, 0), {
      ok: false,
      reason: 'FX rate unavailable',
    });
  });
});

describe('valuePortfolio', () => {
  test('values a long book and reports return against starting cash', () => {
    const v = valuePortfolio(50_000, 100_000, [long(100, 400)], { AAPL: 500 });
    assert.equal(v.longMarketValue, 50_000);
    assert.equal(v.equity, 100_000);
    assert.equal(v.totalUnrealizedPnl, 10_000);
    assert.equal(v.totalReturnPercent, 0);
  });

  test('a short is a liability, not an asset', () => {
    const v = valuePortfolio(100_000, 100_000, [long(-10, 100)], { AAPL: 120 });
    assert.equal(v.shortMarketValue, 1200);
    assert.equal(v.equity, 98_800);
    assert.equal(v.totalUnrealizedPnl, -200);
  });

  test('a missing price falls back to average cost rather than zero', () => {
    const v = valuePortfolio(0, 100_000, [long(10, 100)], {});
    assert.equal(v.equity, 1000);
    assert.equal(v.totalUnrealizedPnl, 0);
  });

  test('preserves sub-cent crypto prices in the portfolio snapshot', () => {
    const v = valuePortfolio(
      100_000,
      100_000,
      [{
        symbol: 'SHIBUSDT', assetType: 'crypto', quantity: 1_000_000,
        currency: 'USDT', avgCostNative: 0.00001234, costBasisUsd: 12.34,
      }],
      { SHIBUSDT: 0.00001321 },
      {},
      { USDT: 1 },
    );
    assert.equal(v.positions[0]?.priceNative, 0.00001321);
    assert.equal(v.positions[0]?.priceUsd, 0.00001321);
    assert.equal(v.positions[0]?.price, 0.00001321);
    assert.equal(v.positions[0]?.avgCost, 0.00001234);
  });

  test('reports missing foreign FX separately from missing prices', () => {
    const v = valuePortfolio(
      0,
      100_000,
      [{ ...long(10, 100), symbol: 'VOD.L', currency: 'GBP', costBasisUsd: 1_250 }],
      { 'VOD.L': 110 },
      {},
      {},
    );
    assert.deepEqual(v.missingPrices, []);
    assert.deepEqual(v.missingFxRates, ['GBP']);
    assert.equal(v.equity, 1_375);
  });

  test('the margin-call boundary is strict, so equity exactly at maintenance is not a call', () => {
    // 25% maintenance on 1000 gross = 250.
    const at = valuePortfolio(250 - 1000, 100_000, [long(10, 100)], { AAPL: 100 });
    assert.equal(at.equity, at.maintenanceRequirement);
    assert.equal(at.marginCall, false);

    const below = valuePortfolio(249 - 1000, 100_000, [long(10, 100)], { AAPL: 100 });
    assert.equal(below.marginCall, true);
  });

  test('no exposure is never a margin call, however low equity is', () => {
    const v = valuePortfolio(-5000, 100_000, [], {});
    assert.equal(v.grossExposure, 0);
    assert.equal(v.marginCall, false);
  });

  test('portfolio weights sum to 100 across a mixed book', () => {
    const v = valuePortfolio(
      10_000,
      100_000,
      [long(10, 100), { symbol: 'MSFT', assetType: 'stock', quantity: -5, avgCost: 200 }],
      { AAPL: 100, MSFT: 200 },
    );
    const total = v.positions.reduce((sum, p) => sum + p.portfolioWeight, 0);
    assert.equal(Math.round(total), 100);
  });
});

// ── New behaviour ────────────────────────────────────────────────────────────

describe('computeStats', () => {
  test('pre-aggregated database totals preserve the exact public calculation', () => {
    const trades = [
      { realizedPnl: 0, commission: 1 },
      { realizedPnl: 125.555, commission: 2 },
      { realizedPnl: -25.111, commission: 3 },
    ];
    const fromRows = computeStats(trades);
    const fromAggregate = computeStatsFromTotals({
      realizedTotal: 100.444,
      totalCommission: 6,
      grossProfit: 125.555,
      grossLoss: 25.111,
      wins: 1,
      losses: 1,
      tradeCount: 3,
      bestTrade: 125.555,
      worstTrade: -25.111,
    });
    assert.deepEqual(fromAggregate, fromRows);
  });

  test('an all-losing account reports its least-bad trade, not zero', () => {
    // The bug this replaces: bestTrade seeded at 0 meant a trader who had only
    // ever lost saw "—" where their best result should be.
    const s = computeStats([{ realizedPnl: -50 }, { realizedPnl: -10 }, { realizedPnl: -200 }]);
    assert.equal(s.bestTrade, -10);
    assert.equal(s.worstTrade, -200);
    assert.equal(s.wins, 0);
    assert.equal(s.winRate, 0);
  });

  test('an account with no losses reports null profit factor, never Infinity', () => {
    const s = computeStats([{ realizedPnl: 100 }, { realizedPnl: 50 }]);
    assert.equal(s.profitFactor, null);
    assert.equal(Number.isFinite(s.profitFactor ?? Number.NaN), false);
    // Whatever it is, it must survive a round trip to the client.
    assert.equal(JSON.parse(JSON.stringify({ pf: s.profitFactor })).pf, null);
  });

  test('no trades at all is all zeros and nulls, not NaN', () => {
    const s = computeStats([]);
    assert.equal(s.realizedTotal, 0);
    assert.equal(s.winRate, 0);
    assert.equal(s.expectancy, 0);
    assert.equal(s.bestTrade, null);
    assert.equal(s.worstTrade, null);
    assert.equal(s.profitFactor, null);
  });

  test('opening fills count as trades but as neither wins nor losses', () => {
    const s = computeStats([{ realizedPnl: 0 }, { realizedPnl: 0 }, { realizedPnl: 100 }]);
    assert.equal(s.tradeCount, 3);
    assert.equal(s.wins, 1);
    assert.equal(s.losses, 0);
    assert.equal(s.winRate, 100);
    assert.equal(s.bestTrade, 100);
  });

  test('profit factor, averages and expectancy over a mixed record', () => {
    const s = computeStats([
      { realizedPnl: 300 },
      { realizedPnl: 100 },
      { realizedPnl: -100 },
      { realizedPnl: -100 },
    ]);
    assert.equal(s.grossProfit, 400);
    assert.equal(s.grossLoss, 200);
    assert.equal(s.profitFactor, 2);
    assert.equal(s.avgWin, 200);
    assert.equal(s.avgLoss, 100);
    assert.equal(s.expectancy, 50); // 200 realized over 4 closes
    assert.equal(s.winRate, 50);
  });

  test('commission is aggregated separately and never nets into a trade', () => {
    const s = computeStats([
      { realizedPnl: 0, commission: 1 },
      { realizedPnl: 100, commission: 1 },
    ]);
    assert.equal(s.realizedTotal, 100);
    assert.equal(s.totalCommission, 2);
    assert.equal(s.netRealizedTotal, 98);
    // The opening fill must still not be a loss.
    assert.equal(s.losses, 0);
  });

  test('a missing commission is treated as zero, not NaN', () => {
    const s = computeStats([{ realizedPnl: 100 }]);
    assert.equal(s.totalCommission, 0);
    assert.equal(s.netRealizedTotal, 100);
  });
});

describe('computeDrawdown', () => {
  const at = (t: number, equity: number) => ({ t, equity });

  test('an empty, single or flat series has no drawdown', () => {
    for (const series of [[], [at(1, 100)], [at(1, 100), at(2, 100), at(3, 100)]]) {
      const d = computeDrawdown(series);
      assert.equal(d.maxDrawdownPercent, 0);
      assert.equal(d.maxDrawdownAmount, 0);
      assert.equal(d.currentDrawdownPercent, 0);
    }
  });

  test('a series that only rises never draws down', () => {
    const d = computeDrawdown([at(1, 100), at(2, 110), at(3, 130)]);
    assert.equal(d.maxDrawdownPercent, 0);
    assert.equal(d.currentDrawdownPercent, 0);
  });

  test('measures peak to trough and reports recovery separately', () => {
    // 100 → 200 → 150 → 200: worst fall is 25% off the 200 peak, fully recovered.
    const d = computeDrawdown([at(1, 100), at(2, 200), at(3, 150), at(4, 200)]);
    assert.equal(d.maxDrawdownPercent, 25);
    assert.equal(d.maxDrawdownAmount, 50);
    assert.equal(d.peakEquity, 200);
    assert.equal(d.troughEquity, 150);
    assert.equal(d.currentDrawdownPercent, 0);
  });

  test('a later shallower dip from a higher peak does not overwrite the worst one', () => {
    // The classic running-peak off-by-one: the 50% fall early must survive the
    // 10% fall later, even though the later one happens from a bigger number.
    const d = computeDrawdown([at(1, 100), at(2, 50), at(3, 100), at(4, 1000), at(5, 900)]);
    assert.equal(d.maxDrawdownPercent, 50);
    assert.equal(d.peakEquity, 100);
    assert.equal(d.troughEquity, 50);
    assert.equal(d.currentDrawdownPercent, 10);
  });

  test('reports the live drawdown when the series ends below its peak', () => {
    const d = computeDrawdown([at(1, 100), at(2, 200), at(3, 160)]);
    assert.equal(d.currentDrawdownPercent, 20);
    assert.equal(d.maxDrawdownPercent, 20);
  });

  test('a wiped-out account does not divide by a non-positive peak', () => {
    const d = computeDrawdown([at(1, 0), at(2, -50)]);
    assert.equal(Number.isFinite(d.maxDrawdownPercent), true);
    assert.equal(Number.isNaN(d.maxDrawdownPercent), false);
  });
});

describe('shouldRecordEquityPoint', () => {
  const opts = { minIntervalMs: 60_000, heartbeatMs: 900_000, epsilon: 0.01 };

  test('the first ever sample is always recorded', () => {
    assert.equal(shouldRecordEquityPoint(null, { t: 0, equity: 100 }, opts), true);
  });

  test('a change inside the minimum interval is NOT recorded', () => {
    // The rule inversion this function exists to fix. The previous logic treated
    // elapsed time as a reason to write; here it is a floor.
    const last = { t: 0, equity: 100 };
    assert.equal(shouldRecordEquityPoint(last, { t: 30_000, equity: 500 }, opts), false);
  });

  test('a change past the interval is recorded', () => {
    const last = { t: 0, equity: 100 };
    assert.equal(shouldRecordEquityPoint(last, { t: 61_000, equity: 101 }, opts), true);
  });

  test('an idle account is not resampled every minute', () => {
    // The old behaviour: a flat account wrote a duplicate point every 60s and
    // evicted its own history to store them.
    const last = { t: 0, equity: 100 };
    assert.equal(shouldRecordEquityPoint(last, { t: 120_000, equity: 100 }, opts), false);
  });

  test('but a flat account still gets a heartbeat so the line stays drawn', () => {
    const last = { t: 0, equity: 100 };
    assert.equal(shouldRecordEquityPoint(last, { t: 900_000, equity: 100 }, opts), true);
  });

  test('a sub-epsilon wobble is not a change', () => {
    const last = { t: 0, equity: 100 };
    assert.equal(shouldRecordEquityPoint(last, { t: 61_000, equity: 100.005 }, opts), false);
  });

  test('force overrides every rule, including the interval', () => {
    const last = { t: 0, equity: 100 };
    assert.equal(shouldRecordEquityPoint(last, { t: 1, equity: 100 }, { ...opts, force: true }), true);
  });
});

describe('downsampleEquitySeries', () => {
  const series = (n: number) => Array.from({ length: n }, (_, i) => ({ t: i, equity: i }));

  test('a series already under the cap is returned untouched', () => {
    const s = series(10);
    assert.equal(downsampleEquitySeries(s, 100), s);
  });

  test('thins to the cap', () => {
    assert.equal(downsampleEquitySeries(series(1000), 100).length, 100);
  });

  test('always keeps the first and last point', () => {
    const s = series(1000);
    const out = downsampleEquitySeries(s, 50);
    assert.deepEqual(out[0], s[0]);
    assert.deepEqual(out[out.length - 1], s[s.length - 1]);
  });

  test('output stays in ascending time order', () => {
    const out = downsampleEquitySeries(series(997), 61);
    for (let i = 1; i < out.length; i++) {
      assert.ok(out[i].t > out[i - 1].t, `point ${i} went backwards`);
    }
  });
});

describe('utcDayKey', () => {
  test('formats a fixed instant in UTC', () => {
    // Asserted against a literal epoch, not a locally-constructed Date: this
    // machine is not on UTC and the test must not depend on where it runs.
    assert.equal(utcDayKey(Date.UTC(2026, 7, 3, 12, 0, 0)), '2026-08-03');
  });

  test('pads single-digit months and days', () => {
    assert.equal(utcDayKey(Date.UTC(2026, 0, 9, 0, 0, 0)), '2026-01-09');
  });

  test('midnight UTC belongs to the day it starts', () => {
    assert.equal(utcDayKey(Date.UTC(2026, 7, 3, 0, 0, 0, 0)), '2026-08-03');
    assert.equal(utcDayKey(Date.UTC(2026, 7, 3, 23, 59, 59, 999)), '2026-08-03');
    assert.equal(utcDayKey(Date.UTC(2026, 7, 4, 0, 0, 0, 0)), '2026-08-04');
  });
});

describe('todayPnl', () => {
  test('measures from the previous close when there is one', () => {
    assert.deepEqual(todayPnl(110_000, 100_000, STARTING_CASH), { amount: 10_000, percent: 10 });
  });

  test('falls back to the opening balance only for an account with no close yet', () => {
    assert.deepEqual(todayPnl(101_000, null, 100_000), { amount: 1000, percent: 1 });
  });

  test('a flat day is zero, not a rounding artefact', () => {
    assert.deepEqual(todayPnl(100_000, 100_000, STARTING_CASH), { amount: 0, percent: 0 });
  });

  test('a wiped-out reference does not divide by zero', () => {
    const r = todayPnl(50, 0, 0);
    assert.equal(r.percent, 0);
    assert.equal(Number.isNaN(r.amount), false);
  });
});

describe('normalizeNote', () => {
  test('empty, whitespace and non-strings all mean "no note"', () => {
    assert.equal(normalizeNote(''), undefined);
    assert.equal(normalizeNote('   \n\t  '), undefined);
    assert.equal(normalizeNote(undefined), undefined);
    assert.equal(normalizeNote(null), undefined);
    assert.equal(normalizeNote(42), undefined);
    assert.equal(normalizeNote({ note: 'hi' }), undefined);
  });

  test('trims the edges but keeps the prose intact', () => {
    assert.equal(normalizeNote('  Breakout above the 200-day.  '), 'Breakout above the 200-day.');
  });

  test('paragraph breaks survive; padding does not', () => {
    assert.equal(normalizeNote('Thesis.\n\nRisk: earnings.'), 'Thesis.\n\nRisk: earnings.');
    assert.equal(normalizeNote('Thesis.\n\n\n\n\nRisk.'), 'Thesis.\n\nRisk.');
  });

  test('normalizes CRLF, so a Windows client and a Mac one store the same bytes', () => {
    assert.equal(normalizeNote('one\r\ntwo\rthree'), 'one\ntwo\nthree');
  });

  test('caps over-long input rather than trusting the form', () => {
    const note = normalizeNote('x'.repeat(TRADE_NOTE_MAX_LENGTH + 250));
    assert.equal(note?.length, TRADE_NOTE_MAX_LENGTH);
  });

  test('a note exactly at the cap is kept whole', () => {
    const exact = 'y'.repeat(TRADE_NOTE_MAX_LENGTH);
    assert.equal(normalizeNote(exact), exact);
  });

  // The bug this guards: slicing by UTF-16 unit would cut a surrogate pair in
  // half and store a lone surrogate, which renders as U+FFFD forever after.
  test('truncation never splits an emoji', () => {
    const note = normalizeNote('🚀'.repeat(TRADE_NOTE_MAX_LENGTH));
    assert.equal(note?.includes('�'), false);
    assert.equal([...(note ?? '')].length <= TRADE_NOTE_MAX_LENGTH, true);
    assert.equal([...(note ?? '')].every((c) => c === '🚀'), true);
  });

  // Shipped and caught against a live write: Mongoose's `maxlength` counts
  // UTF-16 units, so a schema capped at TRADE_NOTE_MAX_LENGTH rejected a note
  // this function considers legal — and in the market-order path that
  // ValidationError lands *after* cash and the position are already written.
  // The schemas are sized at 2× for that reason; this pins why.
  test('a capped note can still be twice TRADE_NOTE_MAX_LENGTH in UTF-16 units', () => {
    const note = normalizeNote('🚀'.repeat(TRADE_NOTE_MAX_LENGTH));
    assert.equal([...(note ?? '')].length, TRADE_NOTE_MAX_LENGTH);
    assert.equal(note?.length, TRADE_NOTE_MAX_LENGTH * 2);
  });
});

describe('canonicalPaperSymbol and toYahooCrypto', () => {
  test('canonicalPaperSymbol normalizes diverse crypto ticker notations to <BASE>USDT', () => {
    assert.equal(canonicalPaperSymbol('BTC', 'crypto'), 'BTCUSDT');
    assert.equal(canonicalPaperSymbol('BTCUSDT', 'crypto'), 'BTCUSDT');
    assert.equal(canonicalPaperSymbol('BTC-USDT', 'crypto'), 'BTCUSDT');
    assert.equal(canonicalPaperSymbol('BTCUSD', 'crypto'), 'BTCUSDT');
    assert.equal(canonicalPaperSymbol('BTC-USD', 'crypto'), 'BTCUSDT');
    assert.equal(canonicalPaperSymbol('BINANCE:BTCUSDT', 'crypto'), 'BTCUSDT');
    assert.equal(canonicalPaperSymbol('COINBASE:BTC-USD', 'crypto'), 'BTCUSDT');
    assert.equal(canonicalPaperSymbol('ETH', 'crypto'), 'ETHUSDT');
    assert.equal(canonicalPaperSymbol('SOL-USD', 'crypto'), 'SOLUSDT');
    assert.equal(canonicalPaperSymbol('BTC-USDC', 'crypto'), 'BTCUSDT');
    assert.equal(canonicalPaperSymbol('BTC-FDUSD', 'crypto'), 'BTCUSDT');
    assert.equal(canonicalPaperSymbol('ETH-DAI', 'crypto'), 'ETHUSDT');
    assert.equal(canonicalPaperSymbol('BTC-PYUSD', 'crypto'), 'BTCUSDT');
    assert.equal(canonicalPaperSymbol('BTC-KRW', 'crypto'), 'BTCUSDT');
    assert.equal(canonicalPaperSymbol('TUSD', 'crypto'), 'TUSDUSDT');
    assert.equal(canonicalPaperSymbol('PYUSD', 'crypto'), 'PYUSDUSDT');
    assert.equal(canonicalPaperSymbol('BUSD', 'crypto'), 'BUSDUSDT');
    assert.equal(canonicalPaperSymbol('USDT', 'crypto'), 'USDT');
  });

  test('canonicalPaperSymbol leaves stocks untouched', () => {
    assert.equal(canonicalPaperSymbol('AAPL', 'stock'), 'AAPL');
    assert.equal(canonicalPaperSymbol('NVDA', 'stock'), 'NVDA');
    assert.equal(canonicalPaperSymbol('0700.HK', 'stock'), '0700.HK');
    assert.equal(canonicalPaperSymbol('UBI.PA', 'stock'), 'UBI.PA');
    assert.equal(canonicalPaperSymbol('BRK.B', 'stock'), 'BRK.B');
  });

  test('toYahooCrypto maps all crypto formats cleanly to Yahoo <BASE>-USD', () => {
    assert.equal(toYahooCrypto('BTC'), 'BTC-USD');
    assert.equal(toYahooCrypto('BTCUSDT'), 'BTC-USD');
    assert.equal(toYahooCrypto('BTC-USDT'), 'BTC-USD');
    assert.equal(toYahooCrypto('BTCUSD'), 'BTC-USD');
    assert.equal(toYahooCrypto('BTC-USD'), 'BTC-USD');
    assert.equal(toYahooCrypto('BINANCE:BTCUSDT'), 'BTC-USD');
    assert.equal(toYahooCrypto('ETHUSDT'), 'ETH-USD');
    assert.equal(toYahooCrypto('BTC-USDC'), 'BTC-USD');
    assert.equal(toYahooCrypto('BTC-FDUSD'), 'BTC-USD');
    assert.equal(toYahooCrypto('ETH-DAI'), 'ETH-USD');
    assert.equal(toYahooCrypto('TUSD'), 'TUSD-USD');
    assert.equal(toYahooCrypto('PYUSD'), 'PYUSD-USD');
  });
});

describe('sub-cent execution precision', () => {
  test('market and limit fills preserve a positive low-priced crypto quote', () => {
    const market = computeFillPrice('buy', 'market', 0.00001234);
    const limit = computeFillPrice('buy', 'limit', 0.00001234, 0.000013);
    assert.ok(market > 0);
    assert.ok(limit > 0);
    assert.ok(limit <= 0.000013);
  });

  test('position average cost does not round a sub-cent fill to zero', () => {
    const result = applyFill(100_000, null, 'SHIBUSDT', 'crypto', 'USDT', 1_000_000, 0.00001234, 1);
    assert.equal(result.newPosition?.avgCostNative, 0.00001234);
    assert.equal(result.newPosition?.costBasisUsd, 12.34);
  });
});
