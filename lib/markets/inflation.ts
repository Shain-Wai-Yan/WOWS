/**
 * Global consumer-price inflation, from the IMF's World Economic Outlook.
 *
 * Source: the IMF DataMapper API, series `PCPIPCH` — "Inflation rate, average
 * consumer prices, annual percent change". Free, no key, keyed by ISO 3166-1
 * alpha-3, which is exactly how `world-map.ts` keys its country outlines, so
 * the join needs no lookup table.
 *
 * Why not the World Bank, the other obvious free source: its series stops at
 * the last completed year and then lags a further year or more, which on a page
 * selling itself on live data would be a bad look. The IMF publishes estimates
 * and near-term projections in the same series, so the map can show the year
 * people actually care about.
 *
 * That is also the honesty catch, and the UI states it: WEO figures for the
 * current year are *projections*, not observations. `year` and `isProjection`
 * come back so the caller can caption the map truthfully instead of implying
 * every number was measured.
 *
 * The colour scale and the year picker live in `inflation-scale.ts` — pure and
 * unit-tested, the same split as the alerts and paper-trading engines.
 */
import { TtlCache } from '@/lib/route-cache';
import { pickYear, ratesForYear } from '@/lib/markets/inflation-scale';

const ENDPOINT = 'https://www.imf.org/external/datamapper/api/v1/PCPIPCH';

/**
 * The IMF sits behind a WAF that answers 403 to browser-like User-Agents from a
 * non-browser client — it reads a Chrome UA over a Node TLS handshake as a bot
 * in disguise, which is fair enough. An honest identifying agent is allowed,
 * and is the correct etiquette for a server-to-server call anyway.
 *
 * Do not "fix" a 403 here by pasting in a Mozilla string. That is what causes
 * it.
 */
const USER_AGENT = 'WOWS-Stock-Analyzer/1.0 (market data client)';

/** Annual data. An hour is already far more often than it can possibly change. */
const CACHE_TTL_MS = 60 * 60 * 1000;

export interface InflationSnapshot {
    /** ISO alpha-3 → annual percent change. Economies with no figure are absent. */
    rates: Record<string, number>;
    year: number;
    /** True when `year` is not yet complete, so every figure in it is a forecast. */
    isProjection: boolean;
}

/** Shape of the DataMapper response, which is otherwise untyped JSON. */
interface DataMapperResponse {
    values?: { PCPIPCH?: Record<string, Record<string, number | null>> };
}

const cache = new TtlCache<InflationSnapshot>(1, CACHE_TTL_MS);
const CACHE_KEY = 'imf:pcpipch';

export async function getGlobalInflation(): Promise<InflationSnapshot | null> {
    const cached = cache.get(CACHE_KEY);
    if (cached) return cached;

    const response = await fetch(ENDPOINT, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        cache: 'no-store',
    });

    if (!response.ok) throw new Error(`IMF DataMapper failed: ${response.status}`);

    const payload = (await response.json()) as DataMapperResponse;
    const series = payload?.values?.PCPIPCH;
    if (!series) throw new Error('IMF DataMapper returned no PCPIPCH series');

    const currentYear = new Date().getUTCFullYear();
    const year = pickYear(series, currentYear);
    if (year === null) return null;

    const rates = ratesForYear(series, year);

    const snapshot: InflationSnapshot = {
        rates,
        year,
        isProjection: year >= currentYear,
    };

    cache.set(CACHE_KEY, snapshot);
    return snapshot;
}
