import { getGlobalInflation } from "@/lib/markets/inflation";
import { bandKeyFor, fillFor } from "@/lib/markets/inflation-scale";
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
 * were passed as props to a client component. The legend and the hover
 * behaviour live in `InflationMapFrame`, which drives both through `data-`
 * attributes rather than owning the paths.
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

    // Counted from the countries actually drawn, so the header reports what is
    // shaded rather than what the IMF published. A 110m world map has no room
    // for city-states, and Singapore having a figure is no help if it is half a
    // pixel wide.
    const drawn = WORLD_COUNTRIES.filter((country) => rates[country.id] !== undefined);

    // Named in the alt text so a screen reader gets the headline the map makes
    // visually, rather than "world map" and nothing else.
    const highest = drawn.reduce<{ name: string; value: number } | null>((top, country) => {
        const value = rates[country.id];
        return top === null || value > top.value ? { name: country.name, value } : top;
    }, null);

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
                    {drawn.length} economies
                </span>
            </div>

            <div className="p-4 sm:p-6">
                <InflationMapFrame>
                    <svg
                        viewBox={`0 0 ${WORLD_MAP_WIDTH} ${WORLD_MAP_HEIGHT}`}
                        className="block w-full"
                        role="img"
                        aria-label={
                            highest
                                ? `World map shaded by consumer price inflation in ${year}. ${highest.name} is highest at ${format(highest.value)} percent.`
                                : `World map shaded by consumer price inflation in ${year}.`
                        }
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
                                    // Drives the legend's band highlight, in CSS.
                                    data-band={bandKeyFor(rate)}
                                    className="cursor-default transition-[stroke,stroke-width] hover:stroke-gray-100 hover:[stroke-width:1.25]"
                                />
                            );
                        })}
                    </svg>
                </InflationMapFrame>

                <p className="mt-6 border-t border-hairline pt-4 text-[11px] leading-relaxed text-gray-500">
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
