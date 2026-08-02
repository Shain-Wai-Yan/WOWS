'use client';

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Company / asset logo for a ticker.
 *
 * The watchlist table already rendered these inline, but with no error
 * handling — a symbol the CDN has never heard of returned a 404 HTML body and
 * the row showed a broken-image glyph. That is fine for the blue chips on a
 * watchlist and very much not fine on the movers table, where the interesting
 * names are small caps the CDN often doesn't cover. So the fallback is the
 * point of this component: on failure it renders a monogram plate that looks
 * deliberate rather than broken.
 *
 * The plate stays literally white in both themes because the upstream logos are
 * PNGs drawn for a white background; the ring gives it an edge in light mode
 * where white-on-white would disappear.
 */

const SIZES = {
  sm: { box: "h-7 w-7 rounded-md", text: "text-[10px]", px: 28 },
  md: { box: "h-9 w-9 rounded-lg", text: "text-xs", px: 36 },
  lg: { box: "h-10 w-10 rounded-lg", text: "text-sm", px: 40 },
} as const;

/** Strips the pair suffix so BTC-USD shows "BT", not "BT" from "BTC-USD". */
function monogram(symbol: string): string {
  const base = symbol.split(/[-.]/)[0] || symbol;
  return base.slice(0, 2).toUpperCase();
}

const SymbolLogo = ({
  symbol,
  size = "md",
  className,
}: {
  symbol: string;
  size?: keyof typeof SIZES;
  className?: string;
}) => {
  const [failed, setFailed] = useState(false);
  const { box, text, px } = SIZES[size];

  if (failed) {
    return (
      <div
        aria-hidden
        className={cn(
          "flex shrink-0 items-center justify-center bg-surface-3 font-bold tracking-tight text-gray-400 ring-1 ring-hairline",
          box,
          text,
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
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- next/image would
          need every logo CDN in remotePatterns and buys nothing here: these are
          tiny, already-cached PNGs and we need onError to drive the fallback. */}
      <img
        src={`https://financialmodelingprep.com/image-stock/${encodeURIComponent(symbol)}.png`}
        alt=""
        loading="lazy"
        decoding="async"
        width={px}
        height={px}
        onError={() => setFailed(true)}
        className="h-full w-full object-contain p-1"
      />
    </div>
  );
};

export default SymbolLogo;
