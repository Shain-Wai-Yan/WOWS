"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useEffect,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { addToWatchlist, removeFromWatchlist } from "@/lib/actions/watchlist.actions";
import { areSameCryptoAsset } from "@/lib/instruments/crypto-symbol";

type WatchlistContextValue = {
  /** False only while the current user's membership list is hydrating. */
  ready: boolean;
  /** True while a mutation for the given symbol is in flight. */
  isPending: (symbol: string) => boolean;
  /** Whether the given symbol is in the watchlist. */
  isWatched: (symbol: string) => boolean;
  /** Set of tracked symbols */
  symbols: Set<string>;
  /** Optimistically toggle a symbol; persists via server action with rollback on failure. */
  toggle: (symbol: string, company: string) => void;
};

const WatchlistContext = createContext<WatchlistContextValue | null>(null);

const normalize = (symbol: string) => symbol.trim().toUpperCase();

export function WatchlistProvider({
  initialSymbols = [],
  ready = true,
  userId,
  children,
}: {
  initialSymbols?: string[];
  ready?: boolean;
  userId?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const [symbols, setSymbols] = useState<Set<string>>(
    () => new Set(initialSymbols.map(normalize))
  );
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const pendingRef = useRef(new Set<string>());
  const [, startTransition] = useTransition();
  const initialSignature = initialSymbols.map(normalize).sort().join("|");

  // The static shell starts empty; once the shared client session resolves,
  // AppProviders supplies this user's symbols without rerendering the route.
  useEffect(() => {
    setSymbols(new Set(initialSymbols.map(normalize)));
    pendingRef.current.clear();
    setPending(new Set());
    // The normalized signature avoids resetting optimistic state just because
    // a parent produced an equivalent array instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSignature, userId]);

  const isWatched = useCallback(
    (symbol: string) => {
      if (!ready) return false;
      const key = normalize(symbol);
      if (symbols.has(key)) return true;
      for (const s of symbols) {
        if (areSameCryptoAsset(s, key)) return true;
      }
      return false;
    },
    [ready, symbols]
  );

  const isPending = useCallback(
    (symbol: string) => {
      const key = normalize(symbol);
      if (pending.has(key)) return true;
      for (const p of pending) {
        if (areSameCryptoAsset(p, key)) return true;
      }
      return false;
    },
    [pending]
  );

  const setPendingFor = useCallback((key: string, on: boolean) => {
    if (on) pendingRef.current.add(key);
    else pendingRef.current.delete(key);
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
      // Check if this symbol or an equivalent crypto pair variant is already tracked
      let existingKey: string | null = null;
      if (symbols.has(key)) {
        existingKey = key;
      } else {
        for (const s of symbols) {
          if (areSameCryptoAsset(s, key)) {
            existingKey = s;
            break;
          }
        }
      }

      const wasWatched = existingKey !== null;
      const targetKey = existingKey || key;

      // State updates are not synchronous; the ref closes the double-click
      // window before React can render the disabled state.
      if (pendingRef.current.has(targetKey)) return;

      // Optimistic update.
      setSymbols((prev) => {
        const next = new Set(prev);
        if (wasWatched) {
          for (const s of prev) {
            if (areSameCryptoAsset(s, targetKey)) next.delete(s);
          }
        } else {
          next.add(targetKey);
        }
        return next;
      });
      setPendingFor(targetKey, true);

      const rollback = () => {
        setSymbols((prev) => {
          const next = new Set(prev);
          if (wasWatched) next.add(targetKey);
          else next.delete(targetKey);
          return next;
        });
      };

      const requestUserId = userIdRef.current;

      startTransition(async () => {
        try {
          const result = wasWatched
            ? await removeFromWatchlist(targetKey)
            : await addToWatchlist(targetKey, company);

          if (requestUserId !== userIdRef.current) return;

          if (result.success) {
            toast.success(
              wasWatched
                ? `${targetKey} removed from watchlist`
                : `${targetKey} added to watchlist`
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
          if (requestUserId !== userIdRef.current) return;
          console.error("Watchlist toggle error:", err);
          rollback();
          toast.error("Something went wrong");
        } finally {
          if (requestUserId === userIdRef.current) {
            setPendingFor(targetKey, false);
          }
        }
      });
    },
    [router, symbols, setPendingFor]
  );

  const value = useMemo<WatchlistContextValue>(
    () => ({ ready, isPending, isWatched, symbols, toggle }),
    [ready, isPending, isWatched, symbols, toggle]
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
