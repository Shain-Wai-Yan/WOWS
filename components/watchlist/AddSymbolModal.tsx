"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import { Search, Plus, Check, Loader2, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { searchStocks } from "@/lib/actions/finnhub.actions";
import { useWatchlist } from "@/components/WatchlistProvider";
import SymbolLogo from "@/components/SymbolLogo";
import { displaySymbol } from "@/lib/symbol-logo";
import { toNavigationSymbol } from "@/lib/symbol-navigation";

interface AddSymbolModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AddSymbolModal({ open, onOpenChange }: AddSymbolModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StockWithWatchlistStatus[]>([]);
  const [isSearching, startSearching] = useTransition();
  const { ready, isWatched, toggle, isPending } = useWatchlist();
  const requestId = useRef(0);

  useEffect(() => {
    const currentRequest = ++requestId.current;
    if (!open) {
      setQuery("");
      setResults([]);
      return;
    }

    // Search fans out to multiple providers, so wait briefly instead of
    // starting an upstream request for every keystroke. The request id keeps
    // a slower response for an older query from replacing current results.
    const delay = window.setTimeout(() => {
      startSearching(async () => {
        try {
          const data = await searchStocks(query);
          if (currentRequest === requestId.current) setResults(data || []);
        } catch (err) {
          if (currentRequest === requestId.current) {
            console.error("Search failed:", err);
            setResults([]);
          }
        }
      });
    }, query.trim() ? 180 : 0);

    return () => window.clearTimeout(delay);
  }, [open, query]);

  const handleToggle = (symbol: string, name: string) => {
    toggle(symbol, name);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] sm:max-w-md overflow-hidden neu-card border-[var(--neu-rim-dark)] rounded-2xl p-0 shadow-2xl flex flex-col">
        <DialogHeader className="p-4 pb-3 border-b border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)]">
          <div className="flex items-center gap-2">
            <span className="neu-inset-sm h-5 w-1.5 rounded-full bg-brand-400/80 shrink-0 block" aria-hidden="true" />
            <DialogTitle className="text-sm font-bold text-gray-100">Add symbol to watchlist</DialogTitle>
          </div>
        </DialogHeader>

        {/* Search input */}
        <div className="p-3 border-b border-[var(--neu-rim-dark)] bg-[var(--neu-surface-sunken)]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search symbol (e.g. AAPL, BTC, NVDA)..."
              autoFocus
              className="h-10 w-full rounded-xl neu-inset-sm pl-9 pr-8 text-xs text-gray-100 placeholder:text-zinc-500 focus:outline-none transition-all"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Search Results list */}
        <div className="flex-1 overflow-y-auto max-h-[380px] divide-y divide-[var(--neu-rim-dark)]/50">
          {isSearching && results.length === 0 ? (
            <div className="flex items-center justify-center p-8 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin mr-2 text-accent-ink" />
              Searching symbols...
            </div>
          ) : results.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400">
              {query ? `No symbols matching "${query}"` : "Type a symbol or company name to search"}
            </div>
          ) : (
            results.map((item) => {
              const symbol = toNavigationSymbol(item);
              const watched = isWatched(symbol);
              const pending = !ready || isPending(symbol);

              return (
                <div
                  key={`${item.exchange}:${symbol}`}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[var(--neu-surface-raised)]/40 transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <SymbolLogo symbol={symbol} type={item.type} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-gray-100">
                          {displaySymbol(symbol)}
                        </span>
                        {item.type && (
                          <span className="neu-pill-inset px-1.5 py-0.2 font-mono text-[9px] text-zinc-400">
                            {item.type}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-zinc-400">
                        {item.name || item.symbol}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggle(symbol, item.name || symbol)}
                    disabled={pending}
                    className={`tap-target flex h-8 w-8 items-center justify-center rounded-xl text-xs transition-all cursor-pointer ${
                      watched
                        ? "neu-btn-active text-accent-ink"
                        : "neu-btn text-zinc-400 hover:text-gray-100"
                    }`}
                  >
                    {pending ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : watched ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
