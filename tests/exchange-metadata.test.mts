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
  normalizeExchange,
  sessionFromTradingPeriod,
} from '../lib/exchange-metadata.ts';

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
