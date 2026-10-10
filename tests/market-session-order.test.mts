import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { getMarketStatus, exchangeForSymbol, isUsMarketHoliday } from '../lib/exchange-metadata.ts';

describe('Market Session Hours & Multi-Exchange Policy', () => {
  test('exchangeForSymbol correctly resolves international venues', () => {
    assert.equal(exchangeForSymbol('AAPL', 'stock'), 'NYSE');
    assert.equal(exchangeForSymbol('MSFT', 'stock'), 'NYSE');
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
