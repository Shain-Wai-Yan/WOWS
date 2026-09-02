"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useEffect,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { addToWatchlist, removeFromWatchlist } from "@/lib/actions/watchlist.actions";

type WatchlistContextValue = {
  /** False only while the current user's membership list is hydrating. */
  ready: boolean;
  /** True while a mutation for the given symbol is in flight. */
  isPending: (symbol: string) => boolean;
  /** Whether the given symbol is in the watchlist. */
  isWatched: (symbol: string) => boolean;
  /** Optimistically toggle a symbol; persists via server action with rollback on failure. */
  toggle: (symbol: string, company: string) => void;
};

const WatchlistContext = createContext<WatchlistContextValue | null>(null);

const normalize = (symbol: string) => symbol.trim().toUpperCase();

export function WatchlistProvider({
  initialSymbols = [],
  ready = true,
  children,
}: {
  initialSymbols?: string[];
  ready?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [symbols, setSymbols] = useState<Set<string>>(
    () => new Set(initialSymbols.map(normalize))
  );
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const [, startTransition] = useTransition();
  const initialSignature = initialSymbols.map(normalize).sort().join("|");

  // The static shell starts empty; once the shared client session resolves,
  // AppProviders supplies this user's symbols without rerendering the route.
  useEffect(() => {
    setSymbols(new Set(initialSymbols.map(normalize)));
    // The normalized signature avoids resetting optimistic state just because
    // a parent produced an equivalent array instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSignature]);

  const isWatched = useCallback(
    (symbol: string) => symbols.has(normalize(symbol)),
    [symbols]
  );

  const isPending = useCallback(
    (symbol: string) => pending.has(normalize(symbol)),
    [pending]
  );

  const setPendingFor = useCallback((key: string, on: boolean) => {
    setPending((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);

  const toggle = useCallback(
    (symbol: string, company: string) => {
      const key = normalize(symbol);
      const wasWatched = symbols.has(key);

      // Optimistic update.
      setSymbols((prev) => {
        const next = new Set(prev);
        if (wasWatched) next.delete(key);
        else next.add(key);
        return next;
      });
      setPendingFor(key, true);

      const rollback = () => {
        setSymbols((prev) => {
          const next = new Set(prev);
          if (wasWatched) next.add(key);
          else next.delete(key);
          return next;
        });
      };

      startTransition(async () => {
        try {
          const result = wasWatched
            ? await removeFromWatchlist(key)
            : await addToWatchlist(key, company);

          if (result.success) {
            toast.success(
              wasWatched
                ? `${key} removed from watchlist`
                : `${key} added to watchlist`
            );
            // Keep server-rendered rows in sync with the optimistic provider.
            // This makes additions appear immediately and removes stale rows
            // from the chart/sidebar after a successful removal.
            router.refresh();
          } else {
            rollback();
            toast.error(result.error || "Failed to update watchlist");
          }
        } catch (err) {
          console.error("Watchlist toggle error:", err);
          rollback();
          toast.error("Something went wrong");
        } finally {
          setPendingFor(key, false);
        }
      });
    },
    [router, symbols, setPendingFor]
  );

  const value = useMemo<WatchlistContextValue>(
    () => ({ ready, isPending, isWatched, toggle }),
    [ready, isPending, isWatched, toggle]
  );

  return (
    <WatchlistContext.Provider value={value}>
      {children}
    </WatchlistContext.Provider>
  );
}

export function useWatchlist(): WatchlistContextValue {
  const ctx = useContext(WatchlistContext);
  if (!ctx) {
    throw new Error("useWatchlist must be used within a WatchlistProvider");
  }
  return ctx;
}
