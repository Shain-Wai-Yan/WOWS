'use client';

import { useCallback, useRef, useState } from "react";
import type { ReactNode } from "react";

/**
 * Hover/tap readout for the inflation map.
 *
 * The interesting bit is what this component does *not* receive: the map's 176
 * country outlines are about 120KB of path data, and passing them as props
 * would serialise every byte into the RSC payload and ship it to the browser
 * for no reason. Instead the SVG is rendered by the server component above and
 * handed down as `children`, so the geometry arrives as ordinary HTML and this
 * file reads what it needs off `data-` attributes through one delegated
 * listener on the wrapper.
 *
 * That also means one listener rather than 176, which matters on a page whose
 * whole argument is that it feels fast.
 */

type Readout = { name: string; value: string | null; x: number; y: number };

const InflationMapFrame = ({ children }: { children: ReactNode }) => {
    const wrapper = useRef<HTMLDivElement>(null);
    const [readout, setReadout] = useState<Readout | null>(null);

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
            // a tooltip, it just says so.
            value: target.dataset.rate ?? null,
            x: event.clientX - bounds.left,
            y: event.clientY - bounds.top,
        });
    }, []);

    return (
        <div
            ref={wrapper}
            className="relative"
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
    );
};

export default InflationMapFrame;
