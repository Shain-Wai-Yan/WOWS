/**
 * The colour scale and series arithmetic behind the global inflation map.
 *
 * Deliberately import-free, like `lib/paper-trading/engine.ts` and
 * `lib/alerts/engine.ts`: Node's strip-only TypeScript runner has no idea what
 * the `../../` alias means, so anything a test needs to load directly has to stand
 * on its own. The fetching and caching live next door in `inflation.ts`.
 */

export interface InflationBand {
    /** Inclusive lower bound, in percent. */
    from: number;
    /** Exclusive upper bound, or null for the open-ended top band. */
    to: number | null;
    label: string;
    fill: string;
}

/**
 * Breakpoints follow the convention the financial press uses for this map — 0,
 * 3, 7, 12, 25 — rather than even steps. Inflation is not linearly
 * interesting: the gap between 2% and 5% is a policy argument, and the gap
 * between 30% and 60% is the same catastrophe twice.
 *
 * Deflation gets a cool colour rather than the palest warm one, because it is a
 * different problem and not a smaller amount of the same one. On a single-hue
 * ramp it reads as unusually good news.
 */
export const INFLATION_BANDS: InflationBand[] = [
    { from: -Infinity, to: 0, label: 'Deflation', fill: '#4C9FB0' },
    { from: 0, to: 3, label: '0–3%', fill: '#DCC79B' },
    { from: 3, to: 7, label: '3–7%', fill: '#E5B04C' },
    { from: 7, to: 12, label: '7–12%', fill: '#DF8A33' },
    { from: 12, to: 25, label: '12–25%', fill: '#CE5F2C' },
    { from: 25, to: null, label: '25%+', fill: '#B0332C' },
];

/** Theme-aware, so the map doesn't burn holes in the light palette. */
export const NO_DATA_FILL = 'var(--surface-3)';

export function bandFor(value: number): InflationBand {
    // The top band is open-ended, so the scan always terminates on it.
    return (
        INFLATION_BANDS.find((band) => value >= band.from && (band.to === null || value < band.to)) ??
        INFLATION_BANDS[INFLATION_BANDS.length - 1]
    );
}

export function fillFor(value: number | undefined): string {
    return value === undefined || !Number.isFinite(value) ? NO_DATA_FILL : bandFor(value).fill;
}

/**
 * Which band a country belongs to, as a string for the `data-band` attribute
 * the map paths carry. `"none"` when there is no estimate.
 *
 * This is what lets hovering a legend segment light up every country in that
 * band: the highlight is a CSS attribute match in `globals.css`, so it costs no
 * JavaScript per country and works on 176 paths without re-rendering any of
 * them.
 */
export function bandKeyFor(value: number | undefined): string {
    if (value === undefined || !Number.isFinite(value)) return 'none';
    return String(INFLATION_BANDS.indexOf(bandFor(value)));
}

/**
 * The internal breakpoints, for the legend's tick labels — 0, 3, 7, 12, 25.
 * Derived from the bands rather than written out again, so a change to the
 * scale cannot leave the axis lying about it.
 */
export const INFLATION_BREAKPOINTS: number[] = INFLATION_BANDS.slice(1).map((band) => band.from);

/**
 * A country needs a figure before a year is worth drawing. Measured against
 * roughly 190 reporting economies: below this the map is visibly patchy, which
 * means the WEO round for that year has not landed yet.
 */
export const MIN_COVERAGE = 150;

/**
 * Picks the most recent year worth drawing.
 *
 * Walks backwards from the current year rather than taking the newest key
 * present: the WEO series runs five years into the future, and a map captioned
 * 2031 would be presenting a forecast as a fact. Stepping back a year at a time
 * means an unpublished round degrades to the last one that shipped instead of
 * blanking the map.
 */
export function pickYear(
    series: Record<string, Record<string, number | null>>,
    currentYear: number,
    minCoverage = MIN_COVERAGE,
): number | null {
    for (let year = currentYear; year >= currentYear - 5; year--) {
        const key = String(year);
        let covered = 0;

        for (const byYear of Object.values(series)) {
            if (typeof byYear?.[key] === 'number') covered++;
        }

        if (covered >= minCoverage) return year;
    }

    return null;
}

/**
 * Flattens `{ ISO: { year: value } }` down to `{ ISO: value }` for one year,
 * dropping nulls and non-finite entries so callers can treat presence in the
 * result as "there is a real number here".
 */
export function ratesForYear(
    series: Record<string, Record<string, number | null>>,
    year: number,
): Record<string, number> {
    const key = String(year);
    const rates: Record<string, number> = {};

    for (const [iso, byYear] of Object.entries(series)) {
        const value = byYear?.[key];
        // The IMF keys regional aggregates ("WEOWORLD", "AE") the same way it
        // keys countries. They never match a map path, so they cost nothing and
        // are left in rather than maintained as an exclusion list.
        if (typeof value === 'number' && Number.isFinite(value)) rates[iso] = value;
    }

    return rates;
}
