'use client';

import { useCallback, useRef, useState } from "react";
import type { ReactNode } from "react";
import { INFLATION_BANDS, INFLATION_BREAKPOINTS, NO_DATA_FILL } from "@/lib/markets/inflation-scale";

/**
 * Hover behaviour for the inflation map: the country readout, and the legend
 * that filters it.
 *
 * The interesting bit is what this component does *not* receive. The map's 176
 * country outlines are about 90KB of path data, and passing them as props would
 * serialise every byte into the RSC payload. Instead the SVG is rendered by the
 * server component above and handed down as `children`, so the geometry arrives
 * as ordinary HTML and this file works through `data-` attributes: one
 * delegated listener for the readout, and one attribute on the wrapper for the
 * band highlight.
 *
 * That second part is why hovering "25%+" can light up every country in that
 * band without re-rendering anything. Setting `data-active-band` on the wrapper
 * lets a CSS attribute match in `globals.css` do the work — no per-path state,
 * no React pass over 176 elements.
 */

type Readout = { name: string; value: string | null; x: number; y: number };

/** Arrow ends mark the two open-ended bands: below zero and above 25%. */
const END_CAP = 7;
const clipFor = (index: number, total: number) => {
    if (index === 0) return `polygon(100% 0, 100% 100%, ${END_CAP}px 100%, 0 50%, ${END_CAP}px 0)`;
    if (index === total - 1)
        return `polygon(0 0, calc(100% - ${END_CAP}px) 0, 100% 50%, calc(100% - ${END_CAP}px) 100%, 0 100%)`;
    return undefined;
};

const InflationMapFrame = ({ children }: { children: ReactNode }) => {
    const wrapper = useRef<HTMLDivElement>(null);
    const [readout, setReadout] = useState<Readout | null>(null);
    const [activeBand, setActiveBand] = useState<string | null>(null);

    const track = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
        const target = (event.target as Element).closest<SVGPathElement>("[data-country]");
        const bounds = wrapper.current?.getBoundingClientRect();

        if (!target || !bounds) {
            setReadout(null);
            return;
        }

        setReadout({
            name: target.dataset.country ?? "",
            // Absent rather than empty: a country with no IMF figure still gets
            // a readout, it just says so.
            value: target.dataset.rate ?? null,
            x: event.clientX - bounds.left,
            y: event.clientY - bounds.top,
        });
    }, []);

    return (
        <div>
            <div
                ref={wrapper}
                className="inflation-map relative"
                data-active-band={activeBand ?? undefined}
                onPointerMove={track}
                onPointerLeave={() => setReadout(null)}
            >
                {children}

                {readout && (
                    <div
                        role="status"
                        aria-live="polite"
                        className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+0.75rem)] whitespace-nowrap rounded-lg border border-hairline bg-surface-1 px-2.5 py-1.5 shadow-elev-2"
                        style={{ left: readout.x, top: readout.y }}
                    >
                        <span className="block text-xs font-semibold tracking-tight text-gray-100">
                            {readout.name}
                        </span>
                        <span className="tnum block text-xs text-gray-400">
                            {readout.value ? `${readout.value}%` : "No IMF estimate"}
                        </span>
                    </div>
                )}
            </div>

            {/* ── Legend ──
                A continuous scale rather than a row of separate keys. The bands
                are consecutive ranges of one number, so a bar with the
                breakpoints marked on it says that; six detached swatches make
                the reader reassemble the axis in their head. */}
            <div className="mt-6" onPointerLeave={() => setActiveBand(null)}>
                {/* Ticks sit at the boundaries between segments, so each label
                    is placed at its share of the width rather than centred on a
                    segment — the number belongs to the join, not the block. */}
                <div className="relative mx-auto h-4 max-w-md">
                    {INFLATION_BREAKPOINTS.map((breakpoint, i) => (
                        <span
                            key={breakpoint}
                            className="tnum absolute -translate-x-1/2 text-[11px] leading-none text-gray-400"
                            style={{ left: `${((i + 1) / INFLATION_BANDS.length) * 100}%` }}
                        >
                            {breakpoint}%
                        </span>
                    ))}
                </div>

                <div className="mx-auto flex h-3.5 max-w-md gap-px">
                    {INFLATION_BANDS.map((band, i) => {
                        const key = String(i);
                        const active = activeBand === key;

                        return (
                            <button
                                key={band.label}
                                type="button"
                                // Hover on a pointer, focus on a keyboard, and a
                                // tap toggles — on touch there is no hover to
                                // leave, so a second tap has to be the way out.
                                onPointerEnter={() => setActiveBand(key)}
                                onFocus={() => setActiveBand(key)}
                                onBlur={() => setActiveBand(null)}
                                onClick={() => setActiveBand((current) => (current === key ? null : key))}
                                aria-pressed={active}
                                aria-label={`Highlight countries with inflation of ${band.label}`}
                                title={band.label}
                                // Focus grows the segment rather than drawing an
                                // outline: the end caps are shaped with
                                // `clip-path`, which clips an outline away, so
                                // the two segments most likely to be tabbed to
                                // first would be the two with no focus ring.
                                className="flex-1 origin-center cursor-pointer transition-[filter,transform] hover:brightness-110 focus-visible:scale-y-150 focus-visible:brightness-125 focus-visible:outline-none aria-pressed:brightness-125"
                                style={{ backgroundColor: band.fill, clipPath: clipFor(i, INFLATION_BANDS.length) }}
                            />
                        );
                    })}
                </div>

                {/* "Deflation" sits under the left arrow because that is the
                    band it names. "No estimate" gets its own centred line
                    rather than the opposite end of this one: on a single
                    justified row it lands under the 25%+ arrow and reads as a
                    label for it, which is the one thing the key must not do. */}
                <div className="mx-auto mt-2.5 max-w-md text-[11px] leading-none text-gray-500">
                    Deflation
                </div>

                <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] leading-none text-gray-500">
                    <span
                        aria-hidden
                        className="h-2.5 w-2.5 rounded-[2px] ring-1 ring-inset ring-hairline"
                        style={{ backgroundColor: NO_DATA_FILL }}
                    />
                    No estimate
                </div>
            </div>
        </div>
    );
};

export default InflationMapFrame;
