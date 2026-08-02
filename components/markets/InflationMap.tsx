import { getGlobalInflation } from "@/lib/markets/inflation";
import {
    INFLATION_BANDS,
    NO_DATA_FILL,
    fillFor,
} from "@/lib/markets/inflation-scale";
import {
    WORLD_COUNTRIES,
    WORLD_MAP_HEIGHT,
    WORLD_MAP_WIDTH,
} from "@/lib/markets/world-map";
import InflationMapFrame from "@/components/markets/InflationMapFrame";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * World choropleth of consumer-price inflation, from the IMF's World Economic
 * Outlook.
 *
 * A server component on purpose. The country outlines are ~90KB of SVG path
 * data (36KB over the wire); rendering them here means they arrive as markup
 * and never enter the JS bundle, which is what would happen if the geometry
 * were passed as props to a client component. Only the hover readout is
 * client-side, and it reads what it needs off `data-` attributes.
 *
 * The map is on the landing page because it makes a point no feature list can:
 * the same 3% that is unremarkable in one country is a crisis in another, and
 * that is the sort of context the product exists to give.
 */

/** One decimal throughout — the WEO publishes to one, and so should we. */
const format = (value: number) => value.toFixed(1);

/** Reserves the map's real height so the page doesn't jump when it streams in. */
export const InflationMapSkeleton = () => (
    <div className="panel overflow-hidden">
        <div className="panel-head">
            <div className="min-w-0 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-64" />
            </div>
        </div>
        <div className="p-4 sm:p-6">
            <Skeleton
                className="w-full rounded-lg"
                style={{ aspectRatio: `${WORLD_MAP_WIDTH} / ${WORLD_MAP_HEIGHT}` }}
            />
        </div>
    </div>
);

const Legend = () => (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
        {INFLATION_BANDS.map((band) => (
            <div key={band.label} className="flex min-w-0 items-center gap-1.5">
                <span
                    aria-hidden
                    className="h-3 w-3 shrink-0 rounded-[3px] ring-1 ring-inset ring-black/10"
                    style={{ backgroundColor: band.fill }}
                />
                <span className="tnum whitespace-nowrap text-[11px] text-gray-400">{band.label}</span>
            </div>
        ))}
        <div className="flex items-center gap-1.5">
            <span
                aria-hidden
                className="h-3 w-3 shrink-0 rounded-[3px] ring-1 ring-inset ring-hairline"
                style={{ backgroundColor: NO_DATA_FILL }}
            />
            <span className="whitespace-nowrap text-[11px] text-gray-500">No estimate</span>
        </div>
    </div>
);

const InflationMap = async () => {
    let snapshot: Awaited<ReturnType<typeof getGlobalInflation>> = null;

    try {
        snapshot = await getGlobalInflation();
    } catch (error) {
        // A free upstream being unavailable must not take the landing page with
        // it. The section simply doesn't render.
        console.error("[inflation-map] IMF fetch failed", error);
    }

    if (!snapshot) return null;

    const { rates, year, isProjection } = snapshot;

    // Ranked from the countries actually drawn, so the callouts can never name
    // somewhere the reader cannot find on the map — and so the count in the
    // header is what is shaded rather than what the IMF published. A 110m world
    // map has no room for city-states, and Singapore having a figure is no help
    // if it is half a pixel wide.
    const ranked = WORLD_COUNTRIES.filter((country) => rates[country.id] !== undefined)
        .map((country) => ({ name: country.name, value: rates[country.id] }))
        .sort((a, b) => b.value - a.value);

    const hottest = ranked.slice(0, 3);
    const coolest = ranked.slice(-3).reverse();

    return (
        <div className="panel overflow-hidden">
            <div className="panel-head">
                <div className="min-w-0">
                    <h3 className="panel-title">Global inflation map</h3>
                    <p className="panel-subtitle">
                        Consumer prices, annual change · {year}
                        {isProjection ? " (IMF projection)" : ""}
                    </p>
                </div>
                <span className="hidden shrink-0 rounded-md border border-hairline bg-surface-2 px-2 py-1 text-[11px] font-medium text-gray-400 sm:block">
                    {ranked.length} economies
                </span>
            </div>

            <div className="p-4 sm:p-6">
                <InflationMapFrame>
                    <svg
                        viewBox={`0 0 ${WORLD_MAP_WIDTH} ${WORLD_MAP_HEIGHT}`}
                        className="block w-full"
                        role="img"
                        aria-label={`World map shaded by consumer price inflation in ${year}. ${hottest[0]?.name} is highest at ${hottest[0] ? format(hottest[0].value) : "—"} percent.`}
                    >
                        {WORLD_COUNTRIES.map((country) => {
                            const rate = rates[country.id];

                            return (
                                <path
                                    key={country.id}
                                    d={country.d}
                                    fill={fillFor(rate)}
                                    stroke="var(--surface-1)"
                                    strokeWidth={0.5}
                                    strokeLinejoin="round"
                                    vectorEffect="non-scaling-stroke"
                                    data-country={country.name}
                                    data-rate={rate === undefined ? undefined : format(rate)}
                                    className="cursor-default transition-[stroke,stroke-width] hover:stroke-gray-100 hover:[stroke-width:1.25]"
                                />
                            );
                        })}
                    </svg>
                </InflationMapFrame>

                <div className="mt-5 border-t border-hairline pt-4">
                    <Legend />
                </div>

                {/* The two tails, named. A choropleth tells you the shape of the
                    distribution but not who is at the ends of it, and the ends
                    are the part worth remembering. */}
                <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-hairline bg-surface-2 p-3">
                        <dt className="text-[11px] font-medium uppercase tracking-wider text-gray-500">
                            Highest
                        </dt>
                        <dd className="mt-1.5 space-y-1">
                            {hottest.map((country) => (
                                <div key={country.name} className="flex items-baseline justify-between gap-3">
                                    <span className="truncate text-xs text-gray-400">{country.name}</span>
                                    <span className="tnum shrink-0 text-xs font-semibold text-red-400">
                                        {format(country.value)}%
                                    </span>
                                </div>
                            ))}
                        </dd>
                    </div>

                    <div className="rounded-lg border border-hairline bg-surface-2 p-3">
                        <dt className="text-[11px] font-medium uppercase tracking-wider text-gray-500">
                            Lowest
                        </dt>
                        <dd className="mt-1.5 space-y-1">
                            {coolest.map((country) => (
                                <div key={country.name} className="flex items-baseline justify-between gap-3">
                                    <span className="truncate text-xs text-gray-400">{country.name}</span>
                                    <span className="tnum shrink-0 text-xs font-semibold text-gray-300">
                                        {format(country.value)}%
                                    </span>
                                </div>
                            ))}
                        </dd>
                    </div>
                </dl>

                <p className="mt-4 text-[11px] leading-relaxed text-gray-500">
                    Source: IMF World Economic Outlook, average consumer prices, annual percent
                    change.{" "}
                    {isProjection
                        ? `${year} figures are IMF estimates and projections, not observed outcomes.`
                        : `${year} figures are IMF estimates.`}{" "}
                    Countries without a published estimate are unshaded.
                </p>
            </div>
        </div>
    );
};

export default InflationMap;
