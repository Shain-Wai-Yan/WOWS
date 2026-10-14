import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTimestampMs,
  extractDataWindowState,
  TV_COLORS,
  parsePriceNumber,
  formatChangeValue,
  calculateLastDayChange,
} from '../lib/data-window-service.ts';

describe('Data Window Service', () => {
  test('normalizeTimestampMs converts seconds to milliseconds', () => {
    // 1728900000 = Oct 14, 2024 (in seconds)
    assert.equal(normalizeTimestampMs(1728900000), 1728900000000);
    // Already in ms
    assert.equal(normalizeTimestampMs(1728900000000), 1728900000000);
    assert.equal(normalizeTimestampMs(0), 0);
  });

  test('parsePriceNumber parses compact and standard numbers', () => {
    assert.equal(parsePriceNumber('98.67 B'), 98670000000);
    assert.equal(parsePriceNumber('1.25 M'), 1250000);
    assert.equal(parsePriceNumber('45.20 K'), 45200);
    assert.equal(parsePriceNumber('543.52'), 543.52);
    assert.equal(parsePriceNumber('83,196.00'), 83196);
    assert.equal(parsePriceNumber('0.33286'), 0.33286);
    assert.equal(parsePriceNumber('--'), null);
    assert.equal(parsePriceNumber('n/a'), null);
  });

  test('formatChangeValue formats percentage and diff with compact or decimal precision', () => {
    // Large numbers (BNB market cap in billions)
    assert.equal(formatChangeValue(77230000, 0.08, 98670000000), '+77.23 M (+0.08%)');
    assert.equal(formatChangeValue(-9320000, -0.01, 98670000000), '-9.32 M (-0.01%)');
    // Standard equity (MSFT)
    assert.equal(formatChangeValue(-2.37, -0.43, 543.52), '-2.37 (-0.43%)');
    // Sub-dollar crypto
    assert.equal(formatChangeValue(0.00074, 0.22, 0.3336), '+0.00074 (+0.22%)');
  });

  test('calculateLastDayChange accurately computes change relative to previous day close', () => {
    // Oct 13, 2026 23:00 UTC (Yesterday)
    const yesterdayTime = Date.UTC(2026, 9, 13, 23, 0, 0) / 1000;
    // Oct 14, 2026 09:00 UTC (Today)
    const todayTime = Date.UTC(2026, 9, 14, 9, 0, 0) / 1000;

    const barsData = [
      { index: 0, value: [yesterdayTime, 98.50e9, 98.60e9, 98.40e9, 98592770000, 1.2e9] },
      { index: 1, value: [todayTime, 98.60e9, 98.75e9, 98.55e9, 98670000000, 1.25e9] },
    ];

    const mockChart = {
      chartModel: () => ({
        mainSeries: () => ({
          data: () => ({
            bars: () => ({
              size: () => barsData.length,
              last: () => barsData[1],
              valueAt: (idx: number) => barsData[idx]?.value ?? null,
              searchByTime: (timeSec: number, mode: number) => {
                if (mode === -1) {
                  return barsData.filter((b) => b.value[0] <= timeSec).at(-1) ?? null;
                }
                return barsData.find((b) => b.value[0] === timeSec) ?? null;
              },
            }),
          }),
        }),
      }),
    };

    // For Today's bar: previous day close is 98592770000, diff is +77.23 M (+0.08%)
    const resToday = calculateLastDayChange(mockChart, todayTime);
    assert.ok(resToday);
    assert.equal(resToday.value, '+77.23 M (+0.08%)');
    assert.equal(resToday.color, TV_COLORS.up);
  });

  test('extractDataWindowState dynamically injects/updates Last day change', () => {
    const yesterdayTime = Date.UTC(2026, 9, 13, 23, 0, 0) / 1000;
    const todayTime = Date.UTC(2026, 9, 14, 9, 0, 0) / 1000;

    const barsData = [
      { index: 0, value: [yesterdayTime, 98.50e9, 98.60e9, 98.40e9, 98592770000, 1.2e9] },
      { index: 1, value: [todayTime, 98.60e9, 98.75e9, 98.55e9, 98670000000, 1.25e9] },
    ];

    const mockChart = {
      symbol: () => 'BNB',
      resolution: () => '1h',
      chartModel: () => ({
        mainSeries: () => ({
          data: () => ({
            bars: () => ({
              size: () => barsData.length,
              last: () => barsData[1],
              valueAt: (idx: number) => barsData[idx]?.value ?? null,
              searchByTime: (timeSec: number, mode: number) => {
                if (mode === -1) {
                  return barsData.filter((b) => b.value[0] <= timeSec).at(-1) ?? null;
                }
                return barsData.find((b) => b.value[0] === timeSec) ?? null;
              },
            }),
          }),
        }),
      }),
    };

    const crosshairParams = {
      time: todayTime,
      userTime: todayTime,
      entityValues: {
        _seriesId: {
          title: 'BNB · 1h · CRYPTOCAP',
          values: [
            { title: 'Open', value: '98.67 B' },
            { title: 'High', value: '98.75 B' },
            { title: 'Low', value: '98.55 B' },
            { title: 'Close', value: '98.67 B' },
            { title: 'Change', value: '+9.32 M (+0.01%)' },
            { title: 'Volume', value: '1.25 B' },
          ],
        },
      },
    };

    const state = extractDataWindowState(mockChart, crosshairParams);
    assert.ok(state.series);
    const lastDayItem = state.series.items.find((it) => it.title === 'Last day change');
    assert.ok(lastDayItem);
    assert.equal(lastDayItem.value, '+77.23 M (+0.08%)');
    assert.equal(lastDayItem.color, TV_COLORS.up);
    // Verify volume was normalized to 'Vol' for main series
    assert.ok(state.series.items.find((it) => it.title === 'Vol'));
  });

  test('extractDataWindowState parses crosshair move events', () => {
    const timestamp = Date.UTC(2026, 9, 14, 9, 0, 0) / 1000;
    const mockChart = {
      symbol: () => 'BNB',
      resolution: () => '1h',
    };

    const crosshairParams = {
      time: timestamp,
      userTime: timestamp,
      entityValues: {
        _seriesId: {
          title: 'BNB · 1h · CRYPTOCAP',
          values: [
            { title: 'Open', value: '98.67 B' },
            { title: 'High', value: '98.75 B' },
            { title: 'Low', value: '98.55 B' },
            { title: 'Close', value: '98.67 B' },
            { title: 'Change', value: '+9.32 M (+0.01%)' },
            { title: 'Vol', value: '1.25 B' },
            { title: 'Last day change', value: '+77.23 M (+0.08%)' },
          ],
        },
        volume_study_1: {
          title: 'Volume',
          values: [
            { title: 'Volume', value: '1.25 B', color: '#089981' },
          ],
        },
      },
    };

    const state = extractDataWindowState(mockChart, crosshairParams);
    assert.equal(state.atCrosshairPosition, true);
    assert.ok(state.dateInfo);
    assert.equal(state.dateInfo?.date, "Wed 14 Oct '26");
    assert.equal(state.dateInfo?.time, '09:00');

    assert.ok(state.series);
    assert.equal(state.series?.title, 'BNB · 1h · CRYPTOCAP');
    assert.equal(state.series?.items.length, 7);
    assert.equal(state.series?.items[4].color, TV_COLORS.up);

    assert.equal(state.studies.length, 1);
    assert.equal(state.studies[0].title, 'Volume');
    assert.equal(state.studies[0].items[0].value, '1.25 B');
    assert.equal(state.studies[0].items[0].color, '#089981');
  });

  test('extractDataWindowState falls back to chart.getEntityValues when crosshair is outside', () => {
    const timestamp = Date.UTC(2026, 9, 14, 10, 30, 0) / 1000;
    let getEntityValuesCalled = false;

    const mockChart = {
      symbol: () => 'AAPL',
      resolution: () => 'D',
      getEntityValues: () => {
        getEntityValuesCalled = true;
        return {
          atCrosshairPosition: false,
          time: timestamp,
          values: {
            _seriesId: {
              title: 'Apple Inc · 1D · NASDAQ',
              values: [
                { title: 'Open', value: '230.15' },
                { title: 'Close', value: '232.50' },
              ],
            },
          },
        };
      },
    };

    const state = extractDataWindowState(mockChart, null);
    assert.equal(getEntityValuesCalled, true);
    assert.equal(state.atCrosshairPosition, false);
    assert.equal(state.series?.title, 'Apple Inc · 1D · NASDAQ');
    assert.equal(state.dateInfo?.time, '10:30');
  });
});
