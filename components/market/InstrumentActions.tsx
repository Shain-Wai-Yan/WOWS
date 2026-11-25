"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Bell, LineChart, Star } from "lucide-react";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import { useWatchlist } from "@/components/WatchlistProvider";
import WatchlistButton from "@/components/WatchlistButton";
import AlertDialog from "@/components/alerts/AlertDialog";
import { instrumentActionReturn, parseInstrumentAction, signInHref, type InstrumentAction } from "@/lib/config/auth-return";
import type { CryptoVenue } from "@/lib/market-engine/types";

function ResumeAction({ ready, onResume }: { ready: boolean; onResume: (action: InstrumentAction) => void }) {
  const params = useSearchParams();
  const action = parseInstrumentAction(params.get("action"));

  useEffect(() => {
    if (!ready || !action) return;
    const url = new URL(window.location.href);
    if (parseInstrumentAction(url.searchParams.get("action")) !== action) return;
    url.searchParams.delete("action");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    onResume(action);
  }, [action, onResume, ready]);

  return null;
}

const secondary = "inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-hairline bg-surface-2 px-3 py-2 text-sm font-medium text-text-secondary hover:bg-tint-strong hover:text-text-primary";

export default function InstrumentActions({ symbol, company, assetType, venue }: {
  symbol: string;
  company: string;
  assetType: "stock" | "crypto";
  venue?: CryptoVenue;
}) {
  const pathname = usePathname();
  const { authenticated, openTicket } = usePaperTrading();
  const { ready } = useWatchlist();
  const watchlist = useRef<HTMLDivElement>(null);
  const [alertOpen, setAlertOpen] = useState(false);

  const trade = useCallback(() => {
    openTicket(symbol, assetType, { returnTo: instrumentActionReturn(pathname, "paper-trade"), venue });
  }, [assetType, openTicket, pathname, symbol, venue]);

  const resume = useCallback((action: InstrumentAction) => {
    if (action === "paper-trade") trade();
    if (action === "alert") setAlertOpen(true);
    if (action === "watchlist") watchlist.current?.querySelector("button")?.focus();
  }, [trade]);

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      <Suspense fallback={null}>
        <ResumeAction ready={ready && authenticated} onResume={resume} />
      </Suspense>
      <button type="button" onClick={trade} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-amber-950 hover:bg-amber-400">
        <LineChart aria-hidden className="h-4 w-4" />
        Paper trade
      </button>
      {authenticated ? (
        <button type="button" className={secondary} onClick={() => setAlertOpen(true)}>
          <Bell aria-hidden className="h-4 w-4" />
          Set alert
        </button>
      ) : (
        <Link className={secondary} href={signInHref(instrumentActionReturn(pathname, "alert"))}>
          <Bell aria-hidden className="h-4 w-4" />
          Set alert
        </Link>
      )}
      <div ref={watchlist}>
        {authenticated ? (
          <WatchlistButton symbol={symbol} company={company} type="compact" />
        ) : (
          <Link className={secondary} href={signInHref(instrumentActionReturn(pathname, "watchlist"))} aria-label={`Watchlist for ${symbol}`}>
            <Star aria-hidden className="h-4 w-4" />
            <span className="hidden xs:inline">Watchlist</span>
          </Link>
        )}
      </div>
      {alertOpen && authenticated && (
        <AlertDialog open={alertOpen} onOpenChange={setAlertOpen} symbol={symbol} company={company} assetType={assetType} />
      )}
    </div>
  );
}
