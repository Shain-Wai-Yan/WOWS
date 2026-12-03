"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import TrackedScreener from "@/components/markets/TrackedScreener";
import { useWatchlist } from "@/components/WatchlistProvider";
import { usePaperTrading } from "@/components/PaperTradingProvider";

export default function ScreenerClient() {
  const { ready: watchlistReady, symbols: watchedSymbols } = useWatchlist();
  const { authenticated, userId, snapshot } = usePaperTrading();
  const [holdingState, setHoldingState] = useState<{
    userId: string;
    symbols: string[];
  } | null>(null);
  const activeUserIdRef = useRef<string | undefined>(authenticated ? userId : undefined);
  activeUserIdRef.current = authenticated ? userId : undefined;

  useEffect(() => {
    if (!authenticated || !userId) {
      setHoldingState(null);
      return;
    }

    setHoldingState((prev) => (prev?.userId === userId ? prev : null));

    if (snapshot) {
      return;
    }

    const controller = new AbortController();
    const requestUserId = userId;
    fetch("/api/paper-trading/holding-symbols", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data: unknown = await res.json();
        if (controller.signal.aborted || activeUserIdRef.current !== requestUserId) return;
        if (!Array.isArray(data)) {
          setHoldingState(null);
          return;
        }
        setHoldingState({
          userId: requestUserId,
          symbols: data.filter((symbol): symbol is string => typeof symbol === "string"),
        });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.warn("[ScreenerClient] Could not load holding symbols:", error);
        if (activeUserIdRef.current === requestUserId) {
          setHoldingState(null);
        }
      });

    return () => controller.abort();
  }, [authenticated, userId, snapshot]);

  const watchlistSymbols = useMemo(() => {
    if (!authenticated || !userId || !watchlistReady) return [];
    return [...watchedSymbols];
  }, [authenticated, userId, watchlistReady, watchedSymbols]);

  const holdingSymbols = useMemo(() => {
    if (!authenticated || !userId) return [];
    if (snapshot) {
      return (snapshot.valuation?.positions ?? [])
        .filter((position) => position.quantity !== 0)
        .map((position) => position.symbol);
    }
    return holdingState?.userId === userId ? holdingState.symbols : [];
  }, [authenticated, userId, snapshot, holdingState]);

  return (
    <TrackedScreener
      watchlistSymbols={watchlistSymbols}
      holdingSymbols={holdingSymbols}
    />
  );
}

