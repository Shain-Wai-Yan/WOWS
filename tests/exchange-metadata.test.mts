/**
 * Tests for exchange session/timezone resolution.
 *
 * The charting library reads `session` and `timezone` as a pair — "0930-1600" is
 * meaningless unless the library also knows it means New York rather than UTC.
 * Getting that wrong misplaces intraday session boundaries and makes the bar-close
 * countdown wrong, which is how this was originally found.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  exchangeSessions,
  exchangeTimezones,
  exchangeForSymbol,
  getMarketStatus,
  normalizeExchange,
  parseSession,
  preferredSession,
  sessionFromTradingPeriod,
} from '../lib/exchange-metadata.ts';
import { nextCheckDelay } from '../lib/paper-trading/work-schedule.ts';

describe('normalizeExchange', () => {
  // Real values seen from Yahoo's `fullExchangeName` / `exchangeName` and Finnhub.
  // These arrive as display names, so an unnormalised lookup misses every time and
  // silently reports the symbol as trading 24x7.
  const upstream: [string, string][] = [
    ['NASDAQ NMS - GLOBAL MARKET', 'NASDAQ'],
    ['NasdaqGS', 'NASDAQ'],
    ['NasdaqCM', 'NASDAQ'],
    ['NYSE', 'NYSE'],
    ['NYSEArca', 'ARCA'],
    ['NYSE MKT', 'AMEX'],
    ['Other OTC', 'OTC'],
    ['London', 'LSE'],
    ['LSE', 'LSE'],
    ['Tokyo', 'TSE'],
    ['Toronto', 'TSX'],
    ['Hong Kong', 'HKEX'],
    ['HKSE', 'HKEX'],
    ['XETRA', 'XETRA'],
    ['Frankfurt', 'FWB'],
    ['Paris', 'EURONEXT'],
    ['Amsterdam', 'EURONEXT'],
    ['Milan', 'EURONEXT'],
    ['Swiss', 'SIX'],
    ['Australian', 'ASX'],
    ['Sydney', 'ASX'],
    ['Shanghai', 'SSE'],
    ['Shenzhen', 'SZSE'],
    ['KSE', 'KRX'],
    ['Taiwan', 'TWSE'],
    ['Singapore', 'SGX'],
    ['Sao Paolo', 'BOVESPA'],
    ['Mexico', 'BMV'],
    ['Tel Aviv', 'TASE'],
    ['Johannesburg', 'JSE'],
    ['Vienna', 'VIE'],
    ['Stockholm', 'STO'],
    ['Oslo', 'OSL'],
    ['Jakarta', 'IDX'],
    ['KLSE', 'BURSA'],
    ['Thailand', 'SET'],
    ['NSE', 'NSE'],
    ['Bombay', 'BSE'],
    ['Athens', 'ATHEN'],
    ['Binance', 'BINANCE'],
    ['CCC', 'COINBASE'],
  ];

  for (const [raw, expected] of upstream) {
    test(`"${raw}" resolves to ${expected}`, () => {
      assert.equal(normalizeExchange(raw), expected);
    });
  }

  test('unknown venues fall back to DEFAULT', () => {
    for (const input of ['SomeUnknownVenue', '', '   ', undefined, null]) {
      assert.equal(normalizeExchange(input), 'DEFAULT');
    }
  });

  test('every resolved code has both a session and a timezone', () => {
    // The pairing is the point: a session without its timezone is unusable.
    const codes = new Set(upstream.map(([, code]) => code));
    codes.add('DEFAULT');
    for (const code of codes) {
      assert.ok(exchangeSessions[code], `${code} is missing a session`);
      assert.ok(exchangeTimezones[code], `${code} is missing a timezone`);
    }
  });

  test('the two maps cover exactly the same exchanges', () => {
    assert.deepEqual(
      Object.keys(exchangeSessions).sort(),
      Object.keys(exchangeTimezones).sort(),
      'maps must stay in step, or a session lands in the wrong timezone',
    );
  });

  test('DEFAULT is self-consistent', () => {
    // 24x7 in UTC is the only pairing that is correct without knowing the venue.
    assert.equal(exchangeSessions['DEFAULT'], '24x7');
    assert.equal(exchangeTimezones['DEFAULT'], 'Etc/UTC');
  });
});

describe('exchangeForSymbol and account scheduling', () => {
  test('maps Yahoo suffixes to the venue that actually trades the symbol', () => {
    assert.equal(exchangeForSymbol('7203.T'), 'TSE');
    assert.equal(exchangeForSymbol('VOD.L'), 'LSE');
    assert.equal(exchangeForSymbol('SAP.DE'), 'XETRA');
    assert.equal(exchangeForSymbol('AAPL'), 'NASDAQ');
    assert.equal(exchangeForSymbol('DIS'), 'NYSE');
    assert.equal(exchangeForSymbol('BTC-USD', 'crypto'), 'BINANCE');
  });

  test('keeps Tokyo positions active during Tokyo hours even when New York is closed', () => {
    const RealDate = globalThis.Date;
    const iso = '2026-08-11T01:00:00Z'; // 10:00 JST, 21:00 ET on Monday
    class FixedDate extends RealDate {
      constructor(...args: ConstructorParameters<typeof RealDate>) {
        super(...(args.length ? args : [iso]) as ConstructorParameters<typeof RealDate>);
      }
      static now() { return new RealDate(iso).getTime(); }
    }
    try {
      globalThis.Date = FixedDate as DateConstructor;
      assert.equal(nextCheckDelay(false, [{ symbol: '7203.T', assetType: 'stock' }], 'normal'), 180_000);
    } finally {
      globalThis.Date = RealDate;
    }
  });
});

describe('sessionFromTradingPeriod', () => {
  // 2026-07-27, a Monday. Epoch seconds.
  const NY_OPEN = Date.UTC(2026, 6, 27, 13, 30) / 1000;  // 09:30 America/New_York (EDT)
  const NY_CLOSE = Date.UTC(2026, 6, 27, 20, 0) / 1000;  // 16:00 America/New_York

  test('renders the session in the exchange timezone, not UTC', () => {
    assert.equal(
      sessionFromTradingPeriod({ start: NY_OPEN, end: NY_CLOSE }, 'America/New_York'),
      '0930-1600',
    );
  });

  test('the same instants in UTC produce a different string', () => {
    // This is the original bug in miniature: exchange-local times read as UTC.
    assert.equal(
      sessionFromTradingPeriod({ start: NY_OPEN, end: NY_CLOSE }, 'Etc/UTC'),
      '1330-2000',
    );
  });

  test('follows daylight saving rather than a fixed offset', () => {
    // Same wall-clock session in January, when New York is on EST (UTC-5).
    const winterOpen = Date.UTC(2026, 0, 26, 14, 30) / 1000;
    const winterClose = Date.UTC(2026, 0, 26, 21, 0) / 1000;
    assert.equal(
      sessionFromTradingPeriod({ start: winterOpen, end: winterClose }, 'America/New_York'),
      '0930-1600',
      'a fixed offset would drift by an hour across the DST boundary',
    );
  });

  test('handles a half-day close', () => {
    const earlyClose = Date.UTC(2026, 6, 27, 17, 0) / 1000; // 13:00 ET
    assert.equal(
      sessionFromTradingPeriod({ start: NY_OPEN, end: earlyClose }, 'America/New_York'),
      '0930-1300',
      'the per-exchange map cannot express this; the reported period can',
    );
  });

  test('pads single-digit hours', () => {
    const open = Date.UTC(2026, 6, 27, 7, 0) / 1000;   // 08:00 Europe/London (BST)
    const close = Date.UTC(2026, 6, 27, 15, 30) / 1000; // 16:30 Europe/London
    assert.equal(sessionFromTradingPeriod({ start: open, end: close }, 'Europe/London'), '0800-1630');
  });

  test('returns null rather than a bad session', () => {
    const cases: [string, ReturnType<typeof sessionFromTradingPeriod>][] = [
      ['missing period', sessionFromTradingPeriod(undefined, 'America/New_York')],
      ['null period', sessionFromTradingPeriod(null, 'America/New_York')],
      ['missing start', sessionFromTradingPeriod({ end: NY_CLOSE }, 'America/New_York')],
      ['missing end', sessionFromTradingPeriod({ start: NY_OPEN }, 'America/New_York')],
      ['missing timezone', sessionFromTradingPeriod({ start: NY_OPEN, end: NY_CLOSE }, null)],
      ['unknown timezone', sessionFromTradingPeriod({ start: NY_OPEN, end: NY_CLOSE }, 'Mars/Olympus')],
      ['end before start', sessionFromTradingPeriod({ start: NY_CLOSE, end: NY_OPEN }, 'America/New_York')],
      ['zero-length', sessionFromTradingPeriod({ start: NY_OPEN, end: NY_OPEN }, 'America/New_York')],
    ];
    for (const [label, result] of cases) {
      assert.equal(result, null, `${label} should yield null so the map fallback applies`);
    }
  });

  test('output always matches the session format the library expects', () => {
    const s = sessionFromTradingPeriod({ start: NY_OPEN, end: NY_CLOSE }, 'America/New_York');
    assert.match(s ?? '', /^\d{4}-\d{4}$/);
  });
});

/**
 * What the charting library is handed as `session` — which drives both the
 * session breaks it draws and its own built-in market-status indicator in the
 * legend, the one visible on every pane of the grid.
 */
describe('preferredSession', () => {
  test('upstream wins for a continuously-traded venue', () => {
    // Yahoo tracks half-days and schedule changes; the map is only a fallback.
    assert.equal(preferredSession('NASDAQ', '0930-1300'), '0930-1300');
  });

  test('the curated session wins where the venue breaks for lunch', () => {
    // Yahoo reports `currentTradingPeriod.regular` as ONE start/end pair, so
    // Tokyo arrives as an unbroken 0900-1530 and the library would show it
    // trading straight through the 1130-1230 break.
    assert.equal(preferredSession('TSE', '0900-1530'), '0900-1130,1230-1530');
    assert.equal(preferredSession('HKEX', '0930-1610'), '0930-1200,1300-1600');
  });

  test('falls back to the map when nothing was reported', () => {
    assert.equal(preferredSession('NASDAQ', null), '0930-1600');
    assert.equal(preferredSession('LSE', undefined), '0800-1630');
  });

  test('an unknown venue still yields a usable session', () => {
    assert.equal(preferredSession('NOSUCHVENUE', null), exchangeSessions['DEFAULT']);
  });
});

describe('parseSession', () => {
  test('a continuously-traded venue parses to one segment', () => {
    assert.deepEqual(parseSession('0930-1600'), [{ open: 570, close: 960 }]);
  });

  test('a lunch-break venue parses to two', () => {
    assert.deepEqual(parseSession('0900-1130,1230-1530'), [
      { open: 540, close: 690 },
      { open: 750, close: 930 },
    ]);
  });

  test('drops a malformed or inverted segment rather than trusting it', () => {
    // `close <= open` would make a segment that can never contain "now", or
    // worse, one that swallows the rest of the day.
    assert.deepEqual(parseSession('0930-0930'), []);
    assert.deepEqual(parseSession('1600-0930'), []);
    assert.deepEqual(parseSession('nonsense'), []);
  });
});

/**
 * The clock is frozen per case: `getMarketStatus` reads `new Date()` and
 * converts it into the exchange's own zone, so the only honest way to test a
 * session boundary is to stand at one.
 */
describe('getMarketStatus across venues', () => {
  const RealDate = Date;
  const at = <T>(iso: string, fn: () => T): T => {
    globalThis.Date = class extends RealDate {
      constructor(...args: ConstructorParameters<typeof RealDate>) {
        super(...(args.length ? args : [iso]) as ConstructorParameters<typeof RealDate>);
      }
      static now() { return new RealDate(iso).getTime(); }
    } as DateConstructor;
    try { return fn(); } finally { globalThis.Date = RealDate; }
  };

  test('Tokyo is shut for lunch, and says so', () => {
    // 2026-08-11 02:45Z is 11:45 JST on a Tuesday — inside 1130-1230.
    const status = at('2026-08-11T02:45:00Z', () => getMarketStatus('TSE'));
    assert.equal(status?.isOpen, false);
    assert.equal(status?.label, 'Lunch break');
    assert.match(status?.detail ?? '', /Reopens in/);
  });

  test('Tokyo trades on either side of that break', () => {
    for (const iso of ['2026-08-11T01:00:00Z', '2026-08-11T04:00:00Z']) {
      assert.equal(at(iso, () => getMarketStatus('TSE'))?.isOpen, true, iso);
    }
  });

  test("Tokyo's afternoon runs to 1530, not the 1500 the table used to claim", () => {
    // 06:20Z is 15:20 JST — open under the real schedule, shut under the old one.
    assert.equal(at('2026-08-11T06:20:00Z', () => getMarketStatus('TSE'))?.isOpen, true);
    assert.equal(at('2026-08-11T06:40:00Z', () => getMarketStatus('TSE'))?.isOpen, false);
  });

  test('Hong Kong breaks for lunch too', () => {
    // 04:30Z is 12:30 HKT, inside 1200-1300.
    assert.equal(at('2026-08-11T04:30:00Z', () => getMarketStatus('HKEX'))?.isOpen, false);
  });

  test('each venue is judged on its own clock, not New York\'s', () => {
    // 01:00Z Tuesday: 10:00 in Tokyo, but 21:00 Monday in New York.
    at('2026-08-11T01:00:00Z', () => {
      assert.equal(getMarketStatus('TSE')?.isOpen, true, 'Tokyo trades at 10:00 JST');
      assert.equal(getMarketStatus('NASDAQ')?.isOpen, false, 'New York is shut at 21:00 ET');
    });
    // 14:00Z Tuesday: 10:00 in New York, 23:00 in Tokyo — the exact inverse.
    at('2026-08-11T14:00:00Z', () => {
      assert.equal(getMarketStatus('NASDAQ')?.isOpen, true);
      assert.equal(getMarketStatus('TSE')?.isOpen, false);
    });
  });

  test('crypto venues are always open', () => {
    at('2026-08-08T03:00:00Z', () => {
      assert.equal(getMarketStatus('BINANCE')?.isOpen, true, 'even on a Saturday');
    });
  });

  test('every venue is shut at the weekend', () => {
    at('2026-08-08T04:00:00Z', () => {
      for (const code of ['NASDAQ', 'TSE', 'HKEX', 'LSE', 'ASX']) {
        assert.equal(getMarketStatus(code)?.isOpen, false, `${code} on a Saturday`);
      }
    });
  });

  test('detects US exchange holidays and early closes with injected clock', () => {
    // 1. New Year's Day 2026 (Thursday Jan 1 at 10:00 ET / 15:00 UTC)
    const newYearStatus = getMarketStatus('NYSE', new Date('2026-01-01T15:00:00Z'));
    assert.equal(newYearStatus?.isOpen, false);
    assert.equal(newYearStatus?.detail, "New Year's Day");

    // 2. Martin Luther King Jr. Day 2026 (Monday Jan 19 at 10:00 ET / 15:00 UTC)
    const mlkStatus = getMarketStatus('NYSE', new Date('2026-01-19T15:00:00Z'));
    assert.equal(mlkStatus?.isOpen, false);
    assert.equal(mlkStatus?.detail, 'Martin Luther King Jr. Day');

    // 3. Presidents' Day 2026 (Monday Feb 16 at 10:00 ET / 15:00 UTC)
    const presidentsStatus = getMarketStatus('NASDAQ', new Date('2026-02-16T15:00:00Z'));
    assert.equal(presidentsStatus?.isOpen, false);
    assert.equal(presidentsStatus?.detail, "Presidents' Day");

    // 4. Good Friday 2026 (Friday Apr 3 at 10:00 ET / 14:00 UTC)
    const goodFridayStatus = getMarketStatus('NASDAQ', new Date('2026-04-03T14:00:00Z'));
    assert.equal(goodFridayStatus?.isOpen, false);
    assert.equal(goodFridayStatus?.detail, 'Good Friday');

    // 5. Memorial Day 2026 (Monday May 25 at 10:00 ET / 14:00 UTC)
    const memorialStatus = getMarketStatus('NYSE', new Date('2026-05-25T14:00:00Z'));
    assert.equal(memorialStatus?.isOpen, false);
    assert.equal(memorialStatus?.detail, 'Memorial Day');

    // 6. Juneteenth 2026 (Friday Jun 19 at 10:00 ET / 14:00 UTC)
    const juneteenthStatus = getMarketStatus('NASDAQ', new Date('2026-06-19T14:00:00Z'));
    assert.equal(juneteenthStatus?.isOpen, false);
    assert.equal(juneteenthStatus?.detail, 'Juneteenth');

    // 7. Independence Day Observed 2026 (July 4 is Saturday; observed Friday July 3)
    const independenceStatus = getMarketStatus('NYSE', new Date('2026-07-03T14:00:00Z'));
    assert.equal(independenceStatus?.isOpen, false);
    assert.equal(independenceStatus?.detail, 'Independence Day (Observed)');

    // 8. Labor Day 2026 (Monday Sept 7 at 10:00 ET / 14:00 UTC)
    const laborStatus = getMarketStatus('NASDAQ', new Date('2026-09-07T14:00:00Z'));
    assert.equal(laborStatus?.isOpen, false);
    assert.equal(laborStatus?.detail, 'Labor Day');

    // 9. Thanksgiving 2026 (Thursday Nov 26 at 10:00 ET / 15:00 UTC)
    const thanksgivingStatus = getMarketStatus('NASDAQ', new Date('2026-11-26T15:00:00Z'));
    assert.equal(thanksgivingStatus?.isOpen, false);
    assert.equal(thanksgivingStatus?.detail, 'Thanksgiving Day');

    // Black Friday early close 2026 (Friday Nov 27 at 13:30 ET / 18:30 UTC): shuts at 13:00 ET
    const blackFridayAfterClose = getMarketStatus('NYSE', new Date('2026-11-27T18:30:00Z'));
    assert.equal(blackFridayAfterClose?.isOpen, false);

    // 10. Christmas Day 2026 (Friday Dec 25 at 10:00 ET / 15:00 UTC)
    const christmasStatus = getMarketStatus('NYSE', new Date('2026-12-25T15:00:00Z'));
    assert.equal(christmasStatus?.isOpen, false);
    assert.equal(christmasStatus?.detail, 'Christmas Day');
  });

  test('accurately handles Daylight Saving Time (EDT in Summer vs EST in Winter)', () => {
    // Summer EDT (UTC-4): Wednesday July 15, 2026
    // 9:25 AM ET = 13:25 UTC -> market is closed before open
    const summerPreOpen = getMarketStatus('NASDAQ', new Date('2026-07-15T13:25:00Z'));
    assert.equal(summerPreOpen?.isOpen, false);
    assert.match(summerPreOpen?.detail ?? '', /Opens in 5m/);

    // 9:35 AM ET = 13:35 UTC -> market is open in summer
    const summerOpen = getMarketStatus('NASDAQ', new Date('2026-07-15T13:35:00Z'));
    assert.equal(summerOpen?.isOpen, true);
    assert.equal(summerOpen?.sessionOpenTime?.toISOString(), '2026-07-15T13:30:00.000Z');

    // Winter EST (UTC-5): Wednesday January 14, 2026
    // In winter, 13:35 UTC is 8:35 AM ET (still closed!)
    const winterAtSummerUtc = getMarketStatus('NASDAQ', new Date('2026-01-14T13:35:00Z'));
    assert.equal(winterAtSummerUtc?.isOpen, false);

    // 9:25 AM ET = 14:25 UTC -> market is closed 5m before open
    const winterPreOpen = getMarketStatus('NASDAQ', new Date('2026-01-14T14:25:00Z'));
    assert.equal(winterPreOpen?.isOpen, false);
    assert.match(winterPreOpen?.detail ?? '', /Opens in 5m/);

    // 9:35 AM ET = 14:35 UTC -> market is open in winter
    const winterOpen = getMarketStatus('NASDAQ', new Date('2026-01-14T14:35:00Z'));
    assert.equal(winterOpen?.isOpen, true);
    assert.equal(winterOpen?.sessionOpenTime?.toISOString(), '2026-01-14T14:30:00.000Z');
  });
});
