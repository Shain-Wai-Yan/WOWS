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

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  bandFor,
  bandKeyFor,
  fillFor,
  pickYear,
  ratesForYear,
  INFLATION_BANDS,
  INFLATION_BREAKPOINTS,
  NO_DATA_FILL,
} from '../lib/markets/inflation-scale.ts';
import { INFLATION_SNAPSHOT } from '../lib/markets/inflation-snapshot.ts';

/**
 * The committed snapshot is now the map's only data source — the live IMF call
 * was removed from the render path after it left the panel missing in
 * production. That makes a bad regeneration of
 * `scripts/build-inflation-snapshot.mjs` a silent way to blank the map on two
 * pages, so these check the generated file rather than the code that reads it.
 */
describe('INFLATION_SNAPSHOT', () => {
  const currentYear = new Date().getUTCFullYear();

  test('covers enough economies for the map to be worth drawing', () => {
    const year = pickYear(INFLATION_SNAPSHOT, currentYear);
    assert.notEqual(year, null, 'no year in the snapshot has usable coverage');

    const rates = ratesForYear(INFLATION_SNAPSHOT, year as number);
    assert.ok(
      Object.keys(rates).length >= 150,
      `only ${Object.keys(rates).length} economies have a figure for ${year}`,
    );
  });

  test('still has a usable year left in it', () => {
    // `pickYear` walks back at most five years, so a snapshot that stops
    // further back than that returns null and the map disappears. This fails
    // while there is still time to re-run the generator.
    const newest = Math.max(
      ...Object.values(INFLATION_SNAPSHOT).flatMap((byYear) => Object.keys(byYear).map(Number)),
    );
    assert.ok(
      newest >= currentYear - 1,
      `snapshot's newest year is ${newest} but it is ${currentYear} — re-run ` +
        `scripts/build-inflation-snapshot.mjs`,
    );
  });

  test('holds only finite numbers', () => {
    for (const [code, byYear] of Object.entries(INFLATION_SNAPSHOT)) {
      for (const [year, value] of Object.entries(byYear)) {
        assert.equal(typeof value, 'number', `${code} ${year} is not a number`);
        assert.ok(Number.isFinite(value), `${code} ${year} is not finite`);
      }
    }
  });

  test('is keyed the way the map is keyed', () => {
    // The join to `world-map.ts` is by ISO 3166-1 alpha-3 and nothing else, so
    // a key of any other shape simply never matches a country.
    for (const code of Object.keys(INFLATION_SNAPSHOT)) {
      assert.match(code, /^[A-Z]{3}$/, `${code} is not an ISO alpha-3 code`);
    }
  });
});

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

describe('bandKeyFor', () => {
  test('returns the band index a country belongs to', () => {
    assert.equal(bandKeyFor(-1), '0');
    assert.equal(bandKeyFor(1), '1');
    assert.equal(bandKeyFor(5), '2');
    assert.equal(bandKeyFor(9), '3');
    assert.equal(bandKeyFor(20), '4');
    assert.equal(bandKeyFor(400), '5');
  });

  test('marks a country with no estimate rather than putting it in a band', () => {
    assert.equal(bandKeyFor(undefined), 'none');
    assert.equal(bandKeyFor(NaN), 'none');
  });
});

describe('INFLATION_BREAKPOINTS', () => {
  test('are the joins between bands, which is where the legend ticks go', () => {
    assert.deepEqual(INFLATION_BREAKPOINTS, [0, 3, 7, 12, 25]);
  });

  test('is one shorter than the band list — n bands have n-1 internal joins', () => {
    assert.equal(INFLATION_BREAKPOINTS.length, INFLATION_BANDS.length - 1);
  });
});

describe('band highlight CSS', () => {
  const css = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'globals.css'),
    'utf8',
  );

  test('has a rule for every band', () => {
    // The highlight is one CSS rule per band because CSS cannot compare two
    // attribute values. Add a band without adding its rule and that band would
    // silently highlight nothing — this is the only thing that would notice.
    for (let i = 0; i < INFLATION_BANDS.length; i++) {
      assert.ok(
        css.includes(`.inflation-map[data-active-band="${i}"] path[data-band="${i}"]`),
        `band ${i} (${INFLATION_BANDS[i].label}) has no highlight rule in globals.css`,
      );
    }
  });

  test('has no rule for a band that does not exist', () => {
    assert.ok(
      !css.includes(`data-active-band="${INFLATION_BANDS.length}"`),
      'a leftover rule points at a band that has been removed',
    );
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
