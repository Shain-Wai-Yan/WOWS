/**
 * Generates `lib/markets/world-map.ts` — the country outlines the inflation map
 * draws.
 *
 * Run manually, not at build time: `node scripts/build-world-map.mjs`. National
 * borders change on a scale of decades, so fetching 800KB of GeoJSON on every
 * deploy to re-derive a file that never changes would be pure waste. The script
 * is committed so the output is reproducible rather than a mystery blob.
 *
 * Source: Natural Earth 1:110m admin-0 countries (public domain).
 *
 * Two things it does that matter:
 *
 * 1. Projects to Miller cylindrical rather than plate carrée. Plate carrée is
 *    one line of arithmetic but stretches high latitudes vertically until
 *    Scandinavia and Canada dominate a map that is supposed to be about
 *    inflation. Miller is the compromise atlases use.
 *
 * 2. Drops rings below an area threshold. The 110m dataset still carries small
 *    islands that render as one sub-pixel speck, and they cost more bytes than
 *    every visible country combined.
 */

import { writeFileSync } from 'node:fs';

const SOURCE =
    'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson';

const WIDTH = 2000;
/** Antarctica is excluded, so the frame stops before the south pole. */
const LAT_MAX = 84;
const LAT_MIN = -56;
/**
 * Smallest ring worth keeping, in square projected units, scaled off WIDTH so
 * changing the frame does not silently change which islands survive. Tuned by
 * eye: below this a ring is one or two pixels at any size this renders at, and
 * the long tail of them costs more bytes than every visible country combined.
 */
const MIN_RING_AREA = (WIDTH / 1000) ** 2 * 1.4;

/**
 * Integer coordinates. At a 2000-unit frame that is finer than one decimal
 * place at 1000 would have been, and it shortens every number in the file —
 * smaller *and* more precise, which is why the frame is 2000 and not 1000.
 */
const PRECISION = 0;

const millerY = (lat) => 1.25 * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 180 / 2.5));

const Y_TOP = millerY(LAT_MAX);
const Y_BOTTOM = millerY(LAT_MIN);
const HEIGHT = (WIDTH * (Y_TOP - Y_BOTTOM)) / (2 * Math.PI);

const project = ([lon, lat]) => [
    ((lon + 180) / 360) * WIDTH,
    ((Y_TOP - millerY(lat)) / (Y_TOP - Y_BOTTOM)) * HEIGHT,
];

const round = (n) => Number(n.toFixed(PRECISION));

/** Shoelace. Sign is irrelevant here — we only compare magnitudes. */
function ringArea(points) {
    let sum = 0;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        sum += points[j][0] * points[i][1] - points[i][0] * points[j][1];
    }
    return Math.abs(sum / 2);
}

/**
 * Emits one subpath, skipping points that round to the same place as the last
 * one. Dense coastlines produce long runs of coordinates that round together
 * and draw nothing.
 */
function ringToPath(ring) {
    const projected = ring.map(project);
    if (ringArea(projected) < MIN_RING_AREA) return '';

    const parts = [];
    let lastX = null;
    let lastY = null;

    for (const [x, y] of projected) {
        const rx = round(x);
        const ry = round(y);
        if (rx === lastX && ry === lastY) continue;
        parts.push(parts.length === 0 ? `M${rx} ${ry}` : `L${rx} ${ry}`);
        lastX = rx;
        lastY = ry;
    }

    // Two points cannot enclose an area; anything shorter is noise.
    return parts.length < 3 ? '' : `${parts.join('')}Z`;
}

function featureToPath(geometry) {
    const polygons =
        geometry.type === 'Polygon'
            ? [geometry.coordinates]
            : geometry.type === 'MultiPolygon'
              ? geometry.coordinates
              : [];

    return polygons
        .flatMap((polygon) => polygon.map(ringToPath))
        .filter(Boolean)
        .join('');
}

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`Natural Earth fetch failed: ${response.status}`);
const { features } = await response.json();

const countries = [];

for (const feature of features) {
    const props = feature.properties;

    // ISO_A3 is literally "-99" for a handful of countries in this dataset
    // (France and Norway among them) because of sovereignty edge cases, so the
    // "EH" variant is the primary and ADM0_A3 the last resort. Getting this
    // wrong silently drops major economies from the map.
    const iso = [props.ISO_A3_EH, props.ISO_A3, props.ADM0_A3].find(
        (code) => code && code !== '-99' && code.length === 3,
    );

    if (!iso || iso === 'ATA') continue;

    const d = featureToPath(feature.geometry);
    if (!d) continue;

    countries.push({ id: iso, name: props.NAME_LONG || props.NAME, d });
}

countries.sort((a, b) => a.id.localeCompare(b.id));

const file = `/**
 * Country outlines for the inflation map, in a ${WIDTH}×${Math.round(HEIGHT)} Miller
 * cylindrical projection.
 *
 * GENERATED — do not edit by hand. Run \`node scripts/build-world-map.mjs\` to
 * rebuild from Natural Earth 1:110m admin-0 (public domain). \`id\` is ISO 3166-1
 * alpha-3, which is what the IMF keys its series by, so the join is direct.
 */

export const WORLD_MAP_WIDTH = ${WIDTH};
export const WORLD_MAP_HEIGHT = ${Math.round(HEIGHT)};

export interface WorldCountry {
    /** ISO 3166-1 alpha-3. */
    id: string;
    name: string;
    d: string;
}

export const WORLD_COUNTRIES: WorldCountry[] = ${JSON.stringify(countries, null, 0).replace(/\},\{/g, '},\n    {').replace(/^\[/, '[\n    ').replace(/\]$/, ',\n]')};
`;

const out = new URL('../lib/markets/world-map.ts', import.meta.url);
writeFileSync(out, file);

console.log(
    `wrote ${countries.length} countries, ${(file.length / 1024).toFixed(0)}KB, viewBox 0 0 ${WIDTH} ${Math.round(HEIGHT)}`,
);
