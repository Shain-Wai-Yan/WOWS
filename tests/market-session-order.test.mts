import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { getMarketStatus, exchangeForSymbol, isUsMarketHoliday } from '../lib/exchange-metadata.ts';

describe('Market Session Hours & Multi-Exchange Policy', () => {
  test('exchangeForSymbol correctly resolves international venues', () => {
    assert.equal(exchangeForSymbol('AAPL', 'stock'), 'NASDAQ');
    assert.equal(exchangeForSymbol('MSFT', 'stock'), 'NASDAQ');
    assert.equal(exchangeForSymbol('META', 'stock'), 'NASDAQ');
    assert.equal(exchangeForSymbol('DIS', 'stock'), 'NYSE');
    assert.equal(exchangeForSymbol('RIO.L', 'stock'), 'LSE');
    assert.equal(exchangeForSymbol('SAP.DE', 'stock'), 'XETRA');
    assert.equal(exchangeForSymbol('7203.T', 'stock'), 'TSE');
    assert.equal(exchangeForSymbol('0700.HK', 'stock'), 'HKEX');
    assert.equal(exchangeForSymbol('SHOP.TO', 'stock'), 'TSX');
    assert.equal(exchangeForSymbol('BTC-USD', 'crypto'), 'BINANCE');
  });

  test('isUsMarketHoliday detects NYSE/NASDAQ federal and exchange holidays', () => {
    // 2026 Christmas Day (Friday Dec 25)
    assert.equal(isUsMarketHoliday(2026, 12, 25, 5).isHoliday, true);
    assert.equal(isUsMarketHoliday(2026, 12, 25, 5).name, 'Christmas Day');

    // 2026 Thanksgiving (Thursday Nov 26)
    assert.equal(isUsMarketHoliday(2026, 11, 26, 4).isHoliday, true);

    // 2026 Black Friday (Friday Nov 27) -> early close at 13:00 ET
    const blackFriday = isUsMarketHoliday(2026, 11, 27, 5);
    assert.equal(blackFriday.isHoliday, false);
    assert.equal(blackFriday.isEarlyClose, true);

    // Regular trading day (Wednesday Oct 14, 2026)
    assert.equal(isUsMarketHoliday(2026, 10, 14, 3).isHoliday, false);
  });

  test('getMarketStatus enforces session boundaries with injected timestamps', () => {
    // US Equities: Wednesday at 10:00 AM ET (14:00 UTC) -> Open
    const usOpen = getMarketStatus('NASDAQ', new Date('2026-10-14T14:00:00Z'));
    assert.equal(usOpen?.isOpen, true);

    // US Equities: Saturday at 10:00 AM ET -> Closed
    const usWeekend = getMarketStatus('NASDAQ', new Date('2026-10-17T14:00:00Z'));
    assert.equal(usWeekend?.isOpen, false);
    assert.equal(usWeekend?.label, 'Market closed');

    // US Equities: Christmas Day 2026 at 10:00 AM ET -> Holiday Closed
    const usHoliday = getMarketStatus('NASDAQ', new Date('2026-12-25T15:00:00Z'));
    assert.equal(usHoliday?.isOpen, false);
    assert.equal(usHoliday?.detail, 'Christmas Day');

    // Tokyo Equities: Tuesday at 11:45 AM JST (02:45 UTC) -> Lunch break
    const tokyoLunch = getMarketStatus('TSE', new Date('2026-08-11T02:45:00Z'));
    assert.equal(tokyoLunch?.isOpen, false);
    assert.equal(tokyoLunch?.label, 'Lunch break');

    // Crypto: Always open regardless of date or time
    const cryptoAnytime = getMarketStatus('BINANCE', new Date('2026-12-25T15:00:00Z'));
    assert.equal(cryptoAnytime?.isOpen, true);
  });
});

import { computeFillPrice, shouldFill } from '../lib/paper-trading/engine.ts';

describe('Limit-Price Invariants & Fill Pricing (Buy and Sell)', () => {
  test('Buy limit invariant: fill price NEVER exceeds the limit price', () => {
    const limit = 100;
    // 1. Live price right at the limit (100) with adverse slippage (5 bps = 100.05):
    // Slippage must be capped strictly at 100.00
    const fillAtLimit = computeFillPrice('buy', 'limit', 100, limit);
    assert.ok(fillAtLimit <= limit, `Buy fill ${fillAtLimit} must be <= limit ${limit}`);
    assert.equal(fillAtLimit, 100);

    // 2. Live price slightly below limit (99.98) where adverse slippage would push it above 100 (100.03):
    // Slippage must be clamped to 100.00
    const fillNearLimit = computeFillPrice('buy', 'limit', 99.98, limit);
    assert.ok(fillNearLimit <= limit, `Buy fill ${fillNearLimit} must be <= limit ${limit}`);
    assert.equal(fillNearLimit, 100);

    // 3. Favorable gap down (live price 90.00):
    // Buyer gets the improvement with slippage (approx 90.05), which is strictly <= 100
    const fillGapDown = computeFillPrice('buy', 'limit', 90, limit);
    assert.ok(fillGapDown <= limit, `Buy gap fill ${fillGapDown} must be <= limit ${limit}`);
    assert.ok(fillGapDown < 91, `Buyer must receive gap price improvement`);
  });

  test('Sell limit invariant: fill price is NEVER below the limit price', () => {
    const limit = 100;
    // 1. Live price right at the limit (100) with adverse slippage (5 bps = 99.95):
    // Slippage must be floor-clamped strictly at 100.00
    const fillAtLimit = computeFillPrice('sell', 'limit', 100, limit);
    assert.ok(fillAtLimit >= limit, `Sell fill ${fillAtLimit} must be >= limit ${limit}`);
    assert.equal(fillAtLimit, 100);

    // 2. Live price slightly above limit (100.02) where adverse slippage would push it below 100 (99.97):
    // Slippage must be floor-clamped to 100.00
    const fillNearLimit = computeFillPrice('sell', 'limit', 100.02, limit);
    assert.ok(fillNearLimit >= limit, `Sell fill ${fillNearLimit} must be >= limit ${limit}`);
    assert.equal(fillNearLimit, 100);

    // 3. Favorable gap up (live price 110.00):
    // Seller gets the improvement with slippage (approx 109.95), which is strictly >= 100
    const fillGapUp = computeFillPrice('sell', 'limit', 110, limit);
    assert.ok(fillGapUp >= limit, `Sell gap fill ${fillGapUp} must be >= limit ${limit}`);
    assert.ok(fillGapUp > 109, `Seller must receive gap price improvement`);
  });

  test('shouldFill triggers only on eligible prices', () => {
    // Buy limit: triggers on <= limit
    assert.equal(shouldFill('limit', 'buy', 99, 100), true);
    assert.equal(shouldFill('limit', 'buy', 100, 100), true);
    assert.equal(shouldFill('limit', 'buy', 100.01, 100), false);

    // Sell limit: triggers on >= limit
    assert.equal(shouldFill('limit', 'sell', 101, 100), true);
    assert.equal(shouldFill('limit', 'sell', 100, 100), true);
    assert.equal(shouldFill('limit', 'sell', 99.99, 100), false);

    // Buy stop: triggers on >= stop
    assert.equal(shouldFill('stop', 'buy', 105, undefined, 100), true);
    assert.equal(shouldFill('stop', 'buy', 95, undefined, 100), false);

    // Sell stop: triggers on <= stop
    assert.equal(shouldFill('stop', 'sell', 95, undefined, 100), true);
    assert.equal(shouldFill('stop', 'sell', 105, undefined, 100), false);

    // Stop-limit orders: must satisfy BOTH stop trigger AND marketable limit price
    // Buy stop-limit: stop = 100, limit = 102
    assert.equal(shouldFill('stop', 'buy', 98, 102, 100), false, 'below stop must not trigger');
    assert.equal(shouldFill('stop', 'buy', 105, 102, 100), false, 'gap beyond limit must NOT fill (prevents manufactured clamp)');
    assert.equal(shouldFill('stop', 'buy', 101, 102, 100), true, 'triggered and within limit must fill');

    // Sell stop-limit: stop = 100, limit = 98
    assert.equal(shouldFill('stop', 'sell', 102, 98, 100), false, 'above stop must not trigger');
    assert.equal(shouldFill('stop', 'sell', 95, 98, 100), false, 'gap below limit must NOT fill (prevents manufactured clamp)');
    assert.equal(shouldFill('stop', 'sell', 99, 98, 100), true, 'triggered and within limit must fill');
  });

  test('Symbol listing venues and ETF classification accuracy', () => {
    assert.equal(exchangeForSymbol('META'), 'NASDAQ');
    assert.equal(exchangeForSymbol('AAPL'), 'NASDAQ');
    assert.equal(exchangeForSymbol('MSFT'), 'NASDAQ');
    assert.equal(exchangeForSymbol('NVDA'), 'NASDAQ');
    assert.equal(exchangeForSymbol('QQQ'), 'NASDAQ');
    assert.equal(exchangeForSymbol('GLD'), 'ARCA');
    assert.equal(exchangeForSymbol('DIS'), 'NYSE');
    assert.equal(exchangeForSymbol('ORCL'), 'NYSE');
  });
});
