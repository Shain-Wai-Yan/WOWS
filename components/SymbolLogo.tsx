"use client";

import type { CSSProperties } from "react";
import { Building2, Coins } from "lucide-react";
import { useInstrumentLogo } from "@/hooks/useInstrumentLogo";
import { cn } from "@/lib/utils";

const SIZES = { xs: 20, sm: 28, md: 36, lg: 40 } as const;

export default function SymbolLogo({ symbol, type, size = "md", className, logoUrl, eager, appearance = "badge" }: {
  symbol: string;
  type?: string;
  size?: keyof typeof SIZES | number;
  className?: string;
  logoUrl?: string;
  eager?: boolean;
  appearance?: "badge" | "compact";
}) {
  const pixels = typeof size === "number" ? size : SIZES[size];
  const { src, assetType, status, onLoad, onError } = useInstrumentLogo(symbol, type, logoUrl);
  const Placeholder = assetType === "crypto" ? Coins : Building2;

  return (
    <span
      aria-hidden
      data-logo-state={status}
      style={{ "--symbol-logo-size": `${pixels}px` } as CSSProperties}
      className={cn(
        "relative grid size-[var(--symbol-logo-size)] shrink-0 place-items-center overflow-hidden rounded-full",
        appearance === "badge" && "ring-1 ring-hairline-strong",
        status === "loaded" ? "bg-white" : "bg-surface-3",
        className,
      )}
    >
      {status !== "loaded" && <Placeholder className="size-[52%] text-text-muted" strokeWidth={1.75} />}
      {src && (
        <span className={cn("absolute overflow-hidden rounded-full", appearance === "badge" ? "inset-[clamp(1px,7.5%,3px)]" : "inset-[clamp(0.5px,4%,1.5px)]")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the logo route already serves a small PNG. */}
          <img
            key={src}
            src={src}
            alt=""
            width={pixels}
            height={pixels}
            decoding="async"
            loading={eager ? "eager" : "lazy"}
            ref={(image) => { if (status === "loading" && image?.complete && image.naturalWidth > 0) onLoad(); }}
            onLoad={onLoad}
            onError={onError}
            className={cn("block size-full object-contain drop-shadow-[0_0_0.5px_rgba(0,0,0,0.4)]", status !== "loaded" && "opacity-0")}
          />
        </span>
      )}
    </span>
  );
}
