"use client";
import React, { useMemo } from "react";
import { WatchlistButtonProps } from "@/types/watchlist.types";
import { Star, X } from "lucide-react";
import { useWatchlist } from "@/components/WatchlistProvider";

const Spinner = ({ className }: { className: string }) => (
  <svg className={`animate-spin ${className}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
  </svg>
);

const WatchlistButton = ({
  symbol,
  company,
  type = "button",
  showTrashIcon = false,
}: WatchlistButtonProps) => {
  const { ready, isWatched, toggle, isPending } = useWatchlist();
  const added = isWatched(symbol);
  const pending = !ready || isPending(symbol);

  const label = useMemo(() => {
    return added ? "Remove from Watchlist" : "Add to Watchlist";
  }, [added]);

  const handleClick = (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    toggle(symbol, company);
  };

  // Compact X button used inside the watchlist table (only shown for watched rows).
  if (type === "remove") {
    return (
      <button
        title={`Remove ${symbol} from watchlist`}
        aria-label={`Remove ${symbol} from watchlist`}
        className="tap-target flex h-7 w-7 sm:h-7.5 sm:w-7.5 items-center justify-center rounded-none border border-hairline bg-surface-2 text-zinc-400 hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400 transition-all duration-150 disabled:opacity-50"
        onClick={handleClick}
        disabled={pending}
      >
        {pending ? <Spinner className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
      </button>
    );
  }

  // Labelled secondary toggle. Used next to the primary "Trade" CTA — two
  // solid gold buttons side by side gave the page no visual hierarchy.
  if (type === "compact") {
    return (
      <button
        onClick={handleClick}
        disabled={pending}
        aria-pressed={added}
        aria-label={added ? `Watching ${symbol}` : `Watchlist for ${symbol}`}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${
          added
            ? "border-yellow-500/40 bg-yellow-500/10 text-accent-ink hover:bg-yellow-500/15"
            : "border-hairline-strong bg-tint text-gray-300 hover:border-yellow-500/30 hover:text-accent-ink"
        }`}
      >
        {pending ? (
          <Spinner className="h-4 w-4" />
        ) : (
          <Star className={`h-4 w-4 ${added ? "fill-accent-ink" : "fill-none"}`} />
        )}
        <span className="hidden xs:inline">{added ? "Watching" : "Watchlist"}</span>
      </button>
    );
  }

  // Star toggle icon — compact, contained button.
  if (type === "icon") {
    return (
      <button
        title={added ? `Remove ${symbol} from watchlist` : `Add ${symbol} to watchlist`}
        aria-label={added ? `Remove ${symbol} from watchlist` : `Add ${symbol} to watchlist`}
        onClick={handleClick}
        disabled={pending}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-all duration-200 disabled:opacity-50 ${
          added
            ? "border-amber-500/30 bg-amber-500/10 text-accent-ink hover:bg-amber-500/20"
            : "border-zinc-700/60 bg-zinc-800/40 text-zinc-500 hover:border-amber-500/30 hover:bg-amber-500/5 hover:text-accent-ink"
        }`}
      >
        {pending ? (
          <Spinner className="h-4 w-4" />
        ) : (
          <Star className={`h-[18px] w-[18px] ${added ? "fill-accent-ink" : "fill-none"}`} />
        )}
      </button>
    );
  }

  return (
    <button className={`watchlist-cta ${added ? "watchlist-cta-active" : ""}`} onClick={handleClick} disabled={pending}>
      {pending ? (
        <Spinner className="h-5 w-5 mr-2" />
      ) : showTrashIcon && added ? (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={1.5}
          stroke="currentColor"
          className="w-5 h-5 mr-2"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 7h12M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2m-7 4v6m4-6v6m4-6v6" />
        </svg>
      ) : null}
      <span>{label}</span>
    </button>
  );
};

export default WatchlistButton;
