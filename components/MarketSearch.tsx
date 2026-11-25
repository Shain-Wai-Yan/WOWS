"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { Search } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";

const SearchCommand = dynamic(() => import("./SearchCommand"), { ssr: false });
const SearchContext = createContext<((opener: HTMLElement) => void) | null>(null);
const subscribeToHydration = () => () => {};

export function SearchTrigger({ label = "Search markets", className, iconOnly = false, showShortcut = false }: {
  label?: string;
  className?: string;
  iconOnly?: boolean;
  showShortcut?: boolean;
}) {
  const showSearch = useContext(SearchContext);
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);

  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={iconOnly ? label : undefined}
      data-market-search-trigger
      className={className}
      disabled={!hydrated || !showSearch}
      onClick={(event) => showSearch?.(event.currentTarget)}
    >
      <Search className={iconOnly ? "h-5 w-5" : "mr-1.5 h-4 w-4 shrink-0"} aria-hidden />
      {!iconOnly && <span>{label}</span>}
      {showShortcut && <Kbd aria-hidden className="ml-auto hidden shrink-0 border border-hairline bg-surface-1 px-1.5 text-[10px] text-text-muted xl:inline-flex">⌘K</Kbd>}
    </button>
  );
}

export function MarketSearchProvider({ children, initialStocks }: { children: ReactNode; initialStocks: StockWithWatchlistStatus[] }) {
  const [{ open, session }, setSearch] = useState({ open: false, session: 0 });
  const opener = useRef<HTMLElement | null>(null);
  const setOpen = useCallback((nextOpen: boolean) => {
    setSearch((current) => current.open === nextOpen ? current : {
      open: nextOpen,
      session: current.session + (nextOpen ? 1 : 0),
    });
  }, []);
  const showSearch = useCallback((button: HTMLElement) => {
    opener.current = button;
    setOpen(true);
  }, [setOpen]);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      if (document.querySelector('[role="dialog"][data-state="open"]:not([data-market-search])')) return;
      event.preventDefault();
      if (event.repeat) return;
      if (!open) {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      }
      setOpen(!open);
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [open, setOpen]);

  const restoreFocus = () => {
    const last = opener.current;
    if (last && last !== document.body && last.isConnected && last.getClientRects().length) {
      last.focus();
      return;
    }
    Array.from(document.querySelectorAll<HTMLElement>("[data-market-search-trigger]"))
      .find((button) => button.getClientRects().length)?.focus();
  };

  return (
    <SearchContext.Provider value={showSearch}>
      {children}
      {session > 0 && <SearchCommand key={session} open={open} onOpenChange={setOpen} initialStocks={initialStocks} restoreFocus={restoreFocus} />}
    </SearchContext.Provider>
  );
}
