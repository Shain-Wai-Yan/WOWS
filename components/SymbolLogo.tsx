'use client';

import { useState } from "react";
import { cn } from "@/lib/utils";
import { logoSources, monogram, getCryptoLogoSources } from "@/lib/symbol-logo";
import { parseCryptoSymbol, isCryptoAsset } from "@/lib/instruments/crypto-symbol";

/**
 * Company / asset logo for a ticker.
 *
 * Two things it handles that a bare `<img>` does not.
 *
 * A fallback: the watchlist table used to render these inline with no error
 * handling, so a symbol the CDN had never heard of returned a 404 HTML body and
 * the row showed a broken-image glyph. Fine for the blue chips on a watchlist,
 * not fine on the movers table where the interesting names are small caps the
 * CDN often misses. On failure this renders a monogram plate that looks
 * deliberate rather than broken.
 *
 * And a source chain: crypto needs a different URL shape and a different
 * provider from equities, which is why most of the crypto tab used to be
 * monogram plates. `logoSources` decides the order and this walks it — see
 * `lib/symbol-logo.ts` for the measurements behind that order.
 *
 * The plate stays literally white in both themes because the upstream logos are
 * PNGs drawn for a white background; the ring gives it an edge in light mode
 * where white-on-white would disappear.
 */

const SIZES = {
    xs: { box: "h-5 w-5 rounded", text: "text-[8px]", px: 20 },
    sm: { box: "h-7 w-7 rounded-md", text: "text-[10px]", px: 28 },
    md: { box: "h-9 w-9 rounded-lg", text: "text-xs", px: 36 },
    lg: { box: "h-10 w-10 rounded-lg", text: "text-sm", px: 40 },
} as const;

const SymbolLogo = ({
    symbol,
    type,
    size = "md",
    className,
    circular = false,
    logoUrl,
}: {
    symbol: string;
    type?: string;
    size?: keyof typeof SIZES;
    className?: string;
    /** Fit the complete mark inside a circular watchlist-style plate. */
    circular?: boolean;
    /** Optional direct logo URL from exchange asset metadata */
    logoUrl?: string;
}) => {
    const rawUnqualified = symbol.trim().split(":").at(-1) || symbol.trim();
    let unqualified = rawUnqualified;
    try {
        unqualified = decodeURIComponent(rawUnqualified);
    } catch {}
    const upper = unqualified.toUpperCase().replace(/[-/_]/g, '');
    const isCrypto = Boolean(
        type === 'crypto' ||
        isCryptoAsset(unqualified) ||
        upper === 'USDC' ||
        upper === 'USDT' ||
        upper === 'DAI' ||
        upper === 'FDUSD' ||
        parseCryptoSymbol(unqualified) ||
        upper.endsWith('USDT') ||
        upper.endsWith('USDC')
    );
    const rawSources = isCrypto ? getCryptoLogoSources(unqualified) : logoSources(symbol, type);
    const sources = logoUrl ? [logoUrl, ...rawSources.filter(s => s !== logoUrl)] : rawSources;
    const logoKey = `${symbol}:${logoUrl ?? ''}`;
    const [failure, setFailure] = useState({ key: logoKey, attempt: 0 });
    const attempt = failure.key === logoKey ? failure.attempt : 0;
    const { box, text, px } = SIZES[size];

    // Past the end of the chain every source has 404'd.
    const src = sources[attempt];

    if (!src) {
        return (
            <div
                aria-hidden
                className={cn(
                    "flex shrink-0 items-center justify-center bg-surface-3 font-bold tracking-tight text-gray-400 ring-1 ring-hairline",
                    box,
                    text,
                    circular && "rounded-full",
                    className,
                )}
            >
                {monogram(symbol)}
            </div>
        );
    }

    return (
        <div
            className={cn(
                "flex shrink-0 items-center justify-center overflow-hidden bg-white ring-1 ring-hairline",
                box,
                circular && "rounded-full",
                className,
            )}
        >
            {/* eslint-disable-next-line @next/next/no-img-element -- next/image would
                need every logo CDN in remotePatterns and buys nothing here: these are
                tiny, already-cached PNGs and we need onError to drive the fallback. */}
            <img
                // Keyed on the URL so React replaces the element on a failure
                // rather than swapping `src` on one that is already in an error
                // state, which does not reliably re-fire `onError`.
                key={src}
                src={src}
                alt=""
                loading="eager"
                fetchPriority="high"
                decoding="async"
                referrerPolicy="no-referrer"
                width={px}
                height={px}
                onError={() => setFailure((current) => ({
                    key: logoKey,
                    attempt: current.key === logoKey ? current.attempt + 1 : 1,
                }))}
                /**
                 * The drop-shadows are a contrast guard, not decoration.
                 *
                 * A meaningful minority of these PNGs are a white glyph on a
                 * transparent background — XRP, ADA, XLM and Apple's among them
                 * — which rendered as an empty white square on a white plate.
                 * There is no way to detect that client-side: reading the
                 * pixels needs a canvas, and these CDNs send no CORS header, so
                 * `getImageData` would throw.
                 *
                 * `drop-shadow` follows the alpha channel rather than the
                 * bounding box, so it traces the glyph itself: a white mark
                 * gains a dark edge and becomes legible, while a dark or
                 * coloured mark gains an edge too faint to notice. Two stops,
                 * tight and soft, because one tight enough to save a thin white
                 * stroke is too hard on a solid logo.
                 */
                style={{
                    filter:
                        "drop-shadow(0 0 0.5px rgba(0,0,0,0.55)) drop-shadow(0 0 1.5px rgba(0,0,0,0.25))",
                }}
                className={cn(
                    "h-full w-full object-contain",
                    circular ? "rounded-full p-[2px]" : "p-1",
                )}
            />
        </div>
    );
};

export default SymbolLogo;
