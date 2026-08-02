/**
 * Tests for the inflation-map data layer.
 *
 * The two things worth pinning down here are the band boundaries — an
 * off-by-one at an edge miscolours a country on a public page — and the year
 * picker, which is the only thing standing between the landing page and a map
 * captioned with an IMF forecast five years out.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  bandFor,
  fillFor,
  pickYear,
  ratesForYear,
  NO_DATA_FILL,
} from '../lib/markets/inflation-scale.ts';

describe('bandFor', () => {
  test('puts negative inflation in the deflation band', () => {
    assert.equal(bandFor(-4.6).label, 'Deflation');
    assert.equal(bandFor(-0.1).label, 'Deflation');
  });

  test('treats exactly zero as the bottom of the 0–3 band, not deflation', () => {
    assert.equal(bandFor(0).label, '0–3%');
  });

  test('is inclusive at the lower bound and exclusive at the upper', () => {
    assert.equal(bandFor(2.999).label, '0–3%');
    assert.equal(bandFor(3).label, '3–7%');
    assert.equal(bandFor(6.999).label, '3–7%');
    assert.equal(bandFor(7).label, '7–12%');
    assert.equal(bandFor(11.999).label, '7–12%');
    assert.equal(bandFor(12).label, '12–25%');
    assert.equal(bandFor(24.999).label, '12–25%');
    assert.equal(bandFor(25).label, '25%+');
  });

  test('sends hyperinflation to the open-ended top band', () => {
    // Argentina hit 219.9% in the 2024 WEO round; Venezuela and Zimbabwe have
    // gone far higher. Nothing may fall off the end of the scale.
    assert.equal(bandFor(219.9).label, '25%+');
    assert.equal(bandFor(10_000).label, '25%+');
    assert.equal(bandFor(Infinity).label, '25%+');
  });
});

describe('fillFor', () => {
  test('returns the no-data fill for a missing value', () => {
    assert.equal(fillFor(undefined), NO_DATA_FILL);
  });

  test('returns the no-data fill rather than a colour for NaN', () => {
    assert.equal(fillFor(NaN), NO_DATA_FILL);
  });

  test('returns a real colour for a real number', () => {
    const fill = fillFor(3.2);
    assert.notEqual(fill, NO_DATA_FILL);
    assert.match(fill, /^#[0-9A-F]{6}$/i);
  });
});

/** Builds `count` countries all carrying a value for each of `years`. */
const series = (years: number[], count: number) => {
  const out: Record<string, Record<string, number | null>> = {};
  for (let i = 0; i < count; i++) {
    out[`C${i}`] = Object.fromEntries(years.map((y) => [String(y), 2.5]));
  }
  return out;
};

describe('pickYear', () => {
  test('picks the current year when the WEO round covering it has landed', () => {
    assert.equal(pickYear(series([2024, 2025, 2026], 160), 2026), 2026);
  });

  test('never picks a year beyond the current one, however much data exists', () => {
    // The WEO series runs years into the future. A map captioned 2031 would be
    // presenting a forecast as a measurement.
    assert.equal(pickYear(series([2026, 2027, 2028, 2029, 2030, 2031], 200), 2026), 2026);
  });

  test('falls back a year when the current round is too sparse', () => {
    const data = series([2024, 2025], 160);
    // A handful of early reporters for 2026 is not a publishable map.
    for (const iso of ['C0', 'C1', 'C2']) data[iso]['2026'] = 3.1;
    assert.equal(pickYear(data, 2026), 2025);
  });

  test('returns null rather than a misleading year when nothing has coverage', () => {
    assert.equal(pickYear(series([2025], 4), 2026), null);
  });

  test('does not count nulls as coverage', () => {
    const data = series([2026], 200);
    for (const iso of Object.keys(data)) data[iso]['2026'] = null;
    assert.equal(pickYear(data, 2026), null);
  });

  test('gives up after five years rather than walking back forever', () => {
    assert.equal(pickYear(series([2010], 200), 2026), null);
  });
});

describe('ratesForYear', () => {
  test('flattens one year and drops countries with no figure', () => {
    const rates = ratesForYear(
      {
        USA: { '2025': 2.7, '2026': 3.2 },
        PRK: { '2025': null },
        SYR: {},
      },
      2025,
    );

    assert.deepEqual(rates, { USA: 2.7 });
  });

  test('keeps a legitimate zero, which is falsy but is a real reading', () => {
    const rates = ratesForYear({ CHE: { '2025': 0 } }, 2025);
    assert.deepEqual(rates, { CHE: 0 });
  });

  test('keeps negative rates', () => {
    const rates = ratesForYear({ THA: { '2025': -0.1 } }, 2025);
    assert.deepEqual(rates, { THA: -0.1 });
  });
});
