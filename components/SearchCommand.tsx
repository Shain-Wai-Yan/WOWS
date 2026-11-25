"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ArrowRight, Loader2, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { searchStocks } from "@/lib/actions/finnhub.actions";
import { useRecentSearches, type RecentSearch } from "@/hooks/useRecentSearches";
import { toNavigationSymbol } from "@/lib/symbol-navigation";
import { marketSearchFilters, marketSearchHref, matchesMarketFilter, popularCryptoSymbols, type MarketSearchFilter } from "@/lib/market-search";
import WatchlistButton from "@/components/WatchlistButton";
import SymbolIcon from "@/components/trade/SymbolIcon";

export default function SearchCommand({ open, onOpenChange, initialStocks, restoreFocus }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialStocks: StockWithWatchlistStatus[];
  restoreFocus: () => void;
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [filter, setFilter] = useState<MarketSearchFilter>("all");
  const [result, setResult] = useState<{ key: string; stocks: StockWithWatchlistStatus[]; failed?: boolean }>();
  const { recent, add: addRecent, clear: clearRecent } = useRecentSearches();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const resultList = useRef<HTMLDivElement>(null);
  const query = searchTerm.trim();
  const key = `${filter}:${query}`;
  const loaded = result?.key === key ? result : undefined;
  const loading = Boolean(query && !loaded);
  const recentMatches = recent.filter((item) => matchesMarketFilter(item.type, filter));
  const featured = filter === "crypto" ? popularCryptoSymbols : filter === "stocks" ? initialStocks.slice(0, 10) : [...initialStocks.slice(0, 5), ...popularCryptoSymbols.slice(0, 4)];
  const stocks = query ? loaded?.stocks ?? [] : featured;
  const heading = query ? "Search results" : filter === "crypto" ? "Popular crypto" : filter === "stocks" ? "Popular stocks" : "Popular markets";

  useEffect(() => {
    if (!open || !query) return;
    let current = true;
    const timeout = window.setTimeout(async () => {
      try {
        const stocks = await searchStocks(query, filter);
        if (current) setResult({ key, stocks });
      } catch {
        if (current) setResult({ key, stocks: [], failed: true });
      }
    }, 250);
    return () => {
      current = false;
      window.clearTimeout(timeout);
    };
  }, [open, query, filter, key]);

  function close() {
    setSearchTerm("");
    setFilter("all");
    setResult(undefined);
    onOpenChange(false);
  }

  function select(item: RecentSearch) {
    addRecent(item);
    close();
  }

  function browse() {
    close();
    router.push(marketSearchHref(query, filter));
  }

  function moveFocus(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const links = Array.from(resultList.current?.querySelectorAll<HTMLAnchorElement>("[data-search-result]") ?? []);
    if (links.length === 0) return;
    if (event.target !== input.current && !links.includes(event.target as HTMLAnchorElement)) return;
    event.preventDefault();
    const current = links.indexOf(event.target as HTMLAnchorElement);
    const next = event.key === "ArrowDown" ? current + 1 : current - 1;
    if (current < 0 && event.key === "ArrowUp") links.at(-1)?.focus();
    else if (links[next]) links[next].focus();
    else input.current?.focus();
  }

  function renderResult(item: RecentSearch, key: string, wasRecent = false) {
    const crypto = item.type === "Crypto";
    const href = `/${crypto ? "crypto" : "stocks"}/${encodeURIComponent(item.symbol)}`;

    return (
      <li key={key} className="search-result-row flex items-center">
        <Link href={href} prefetch={false} onClick={() => select(item)} data-search-result className="search-result-link min-w-0 flex-1">
          <span aria-hidden className="shrink-0"><SymbolIcon symbol={item.symbol} type={item.type} size="lg" /></span>
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-baseline gap-2"><strong className="truncate text-sm font-semibold text-text-primary">{item.symbol}</strong><span className="hidden truncate text-xs text-text-muted sm:inline">{item.exchange}</span></span>
            <span className="block truncate text-xs text-text-secondary">{item.name}</span>
          </span>
          <span className="rounded-md border border-hairline bg-surface-2 px-1.5 py-0.5 text-[11px] text-text-secondary">{item.type || "Stock"}</span>
        </Link>
        {!wasRecent && <WatchlistButton symbol={item.symbol} company={item.name} type="icon" />}
      </li>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(next) => next ? onOpenChange(true) : close()}>
      <DialogContent
        data-market-search
        showCloseButton={false}
        className="search-panel"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          input.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
        onKeyDown={moveFocus}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 px-4 pt-3 sm:px-5 sm:pt-4">
          <DialogTitle className="text-base font-semibold text-text-primary">Search markets</DialogTitle>
          <DialogDescription className="sr-only">Find stocks and crypto by symbol or name.</DialogDescription>
          <DialogClose className="grid size-9 shrink-0 place-items-center rounded-lg text-text-secondary hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-accent-ink" aria-label="Close search"><X className="size-4" aria-hidden /></DialogClose>
        </header>
        <form className="search-panel-field" onSubmit={(event) => { event.preventDefault(); browse(); }}>
          <Search aria-hidden className="size-5 shrink-0 text-text-secondary" />
          <input
            ref={input}
            type="search"
            autoComplete="off"
            aria-label="Search stocks or crypto"
            placeholder="Search stocks or crypto"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            className="search-panel-input"
          />
          {loading && <Loader2 aria-hidden className="h-4 w-4 shrink-0 animate-spin text-text-muted" />}
        </form>
        <div role="group" aria-label="Asset filter" className="flex shrink-0 items-center gap-1.5 px-4 pb-2 sm:px-5">
          {marketSearchFilters.map(({ value, label }) => (
            <button key={value} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value} className="min-h-8 rounded-full border border-transparent px-2.5 text-xs font-medium whitespace-nowrap text-text-secondary hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent-ink aria-pressed:border-hairline-strong aria-pressed:bg-surface-2 aria-pressed:text-text-primary">
              {label}
            </button>
          ))}
        </div>
        <div ref={resultList} className="search-panel-list overflow-y-auto" aria-busy={loading}>
          {!query && recentMatches.length > 0 && (
            <div>
              <div className="search-section-heading flex items-center justify-between">
                <span>Recent searches</span>
                <button type="button" onClick={clearRecent} className="text-xs text-text-secondary underline">Clear</button>
              </div>
              <ul aria-label="Recent searches">{recentMatches.map((item) => renderResult(item, `${item.type}:${item.symbol}`, true))}</ul>
            </div>
          )}
          {loading ? <p role="status" className="search-panel-empty">Searching markets…</p> : stocks.length === 0 ? (
            <p role="status" className="search-panel-empty">
              {loaded?.failed ? "Search is temporarily unavailable." : query ? "No instruments match this search." : "Enter a symbol or instrument name."}
            </p>
          ) : (
            <>
              <p className="search-section-heading">{heading}</p>
              <ul aria-label={heading}>
                {stocks.filter((stock) => stock.symbol).map((stock) => {
                  const symbol = toNavigationSymbol(stock);
                  return renderResult({ symbol, name: stock.name, exchange: stock.exchange, type: stock.type }, `${stock.exchange}:${symbol}:${stock.type}`);
                })}
              </ul>
            </>
          )}
        </div>
        <button type="button" onClick={browse} className="flex min-h-12 w-full shrink-0 items-center gap-3 border-t border-hairline bg-surface-2 px-4 text-left text-sm font-medium text-text-primary hover:bg-surface-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-ink sm:px-5">
          <span className="min-w-0 flex-1 truncate">{query ? `See full results for ${query}` : "Open market search"}</span>
          <ArrowRight aria-hidden className="size-4 shrink-0 text-text-secondary" />
        </button>
      </DialogContent>
    </Dialog>
  );
}
