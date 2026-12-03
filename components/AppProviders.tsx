"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/better-auth/client";
import { getMyWatchlistSymbols } from "@/lib/actions/watchlist.actions";
import { WatchlistProvider } from "@/components/WatchlistProvider";
import { PaperTradingProvider } from "@/components/PaperTradingProvider";
import useHydrated from "@/hooks/useHydrated";
import { useVisitorGate } from "@/hooks/useVisitorGate";
import VisitorGateModal from "@/components/gate/VisitorGateModal";

/**
 * Session-aware client providers live below the static app shell. This lets
 * public routes prerender while retaining live auth changes and personalized
 * watchlist/trading behavior after hydration.
 */
export default function AppProviders({ children, initialWatchlist }: {
  children: React.ReactNode;
  initialWatchlist?: { userId: string; symbols: string[] };
}) {
  const hydrated = useHydrated();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const userId = session?.user?.id;
  const hydratedUserId = hydrated ? userId : undefined;
  const [watchlistSymbols, setWatchlistSymbols] = useState<string[]>([]);
  const [loadedForUserId, setLoadedForUserId] = useState<string | null>(null);
  const seededSymbols = initialWatchlist && initialWatchlist.userId === userId
    ? initialWatchlist.symbols : undefined;
  const needsWatchlist = Boolean(userId) && seededSymbols === undefined;

  const { isGated } = useVisitorGate({
    isAuthenticated: Boolean(hydratedUserId),
    authPending: sessionPending,
    hydrated,
  });

  useEffect(() => {
    try {
      localStorage.removeItem("portfolio_analytics_cache");
    } catch {
      // Storage may be disabled in this browser.
    }
  }, []);

  useEffect(() => {
    let current = true;
    if (!userId || !needsWatchlist) {
      setWatchlistSymbols([]);
      setLoadedForUserId(null);
      return () => { current = false; };
    }

    getMyWatchlistSymbols()
      .then((symbols) => {
        if (!current) return;
        setWatchlistSymbols(symbols);
        setLoadedForUserId(userId);
      })
      .catch(() => {
        if (!current) return;
        setWatchlistSymbols([]);
        setLoadedForUserId(userId);
      });

    return () => { current = false; };
  }, [userId, needsWatchlist]);

  return (
    <WatchlistProvider
      initialSymbols={hydrated ? seededSymbols ?? (loadedForUserId === userId ? watchlistSymbols : []) : []}
      ready={hydrated && !sessionPending && (!needsWatchlist || loadedForUserId === userId)}
      userId={hydratedUserId}
    >
      <PaperTradingProvider authenticated={Boolean(hydratedUserId)} userId={hydratedUserId}>
        {children}
        <VisitorGateModal isOpen={isGated} />
      </PaperTradingProvider>
    </WatchlistProvider>
  );
}
