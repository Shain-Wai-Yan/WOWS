"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useTransition,
} from "react";
import { toast } from "sonner";
import { addToWatchlist, removeFromWatchlist } from "@/lib/actions/watchlist.actions";

type WatchlistContextValue = {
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
  children,
}: {
  initialSymbols?: string[];
  children: React.ReactNode;
}) {
  const [symbols, setSymbols] = useState<Set<string>>(
    () => new Set(initialSymbols.map(normalize))
  );
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const [, startTransition] = useTransition();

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
    [symbols, setPendingFor]
  );

  const value = useMemo<WatchlistContextValue>(
    () => ({ isPending, isWatched, toggle }),
    [isPending, isWatched, toggle]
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
