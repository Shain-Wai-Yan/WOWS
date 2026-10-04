import { getGlobalInflation } from "@/lib/markets/inflation";
import { bandKeyFor, fillFor } from "@/lib/markets/inflation-scale";
import {
    WORLD_COUNTRIES,
    WORLD_MAP_HEIGHT,
    WORLD_MAP_WIDTH,
} from "@/lib/markets/world-map";
import InflationMapFrame from "@/components/markets/InflationMapFrame";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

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
export const InflationMapSkeleton = ({ className }: { className?: string } = {}) => (
    <div className={cn("panel overflow-hidden", className)}>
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

/**
 * `as` matches `PanelHeader`'s prop of the same name, for the same reason: the
 * landing page puts this panel under a section `<h2>`, so the title is an `h3`
 * there, while on the dashboard it is a sibling of the other panels and their
 * titles are `h2`. Hardcoding either one gives the other page an outline that
 * says this panel belongs to whatever came before it.
 */
const InflationMap = async ({
    as: Heading = "h3",
    className,
}: {
    as?: "h2" | "h3";
    className?: string;
} = {}) => {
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
        <div className={cn("panel neu-card overflow-hidden", className)}>
            <div className="panel-head">
                <div className="min-w-0">
                    <Heading className="panel-title">Global inflation map</Heading>
                    <p className="panel-subtitle">
                        Consumer prices, annual change · {year}
                        {isProjection ? " (IMF projection)" : ""}
                    </p>
                </div>
                <span className="neu-pill-inset hidden shrink-0 px-2.5 py-1 text-[11px] font-mono text-zinc-400 sm:block">
                    {drawn.length} economies
                </span>
            </div>

            <div className="p-3 sm:p-5">
                <div className="neu-well rounded-2xl p-2 sm:p-4 overflow-hidden">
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
                </div>

                {/* Shorter on a phone, not just smaller.
                    The full note is 207 characters, and in a 309px column that
                    is four lines at 11px and still four at 9px — it only
                    reaches two lines at 5px, which nothing should be. So the
                    clauses a phone can do without drop out instead: the exact
                    measure (the panel header already says "consumer prices,
                    annual change"), the restatement that projections are not
                    outcomes, and the unshaded key, which the legend carries as
                    a swatch two inches above. What is left is the attribution
                    and the projection caveat — the two things that would be
                    dishonest to omit at any width. */}
                <p className="mt-6 border-t border-[var(--neu-rim-dark)] pt-4 text-[10px] leading-relaxed text-gray-500 sm:text-[11px]">
                    Source: IMF World Economic Outlook
                    <span className="hidden sm:inline">
                        , average consumer prices, annual percent change
                    </span>
                    .{" "}
                    {isProjection ? (
                        <>
                            {year} figures are IMF estimates and projections
                            <span className="hidden sm:inline">, not observed outcomes</span>.
                        </>
                    ) : (
                        <>{year} figures are IMF estimates.</>
                    )}
                    <span className="hidden sm:inline">
                        {" "}
                        Countries without a published estimate are unshaded.
                    </span>
                </p>
            </div>
        </div>
    );
};

export default InflationMap;
