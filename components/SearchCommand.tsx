"use client"

import { useCallback, useEffect, useState } from "react"
import { CommandDialog, CommandInput, CommandList } from "@/components/ui/command"
import { Button } from "@/components/ui/button";
import { Clock, Loader2, Search as SearchIcon, TrendingUp } from "lucide-react";
import Link from "next/link";
import { searchStocks } from "@/lib/actions/finnhub.actions";
import { useDebounce } from "@/hooks/useDebounce";
import { useRecentSearches, type RecentSearch } from "@/hooks/useRecentSearches";
import { Skeleton } from "@/components/ui/skeleton";
import WatchlistButton from "@/components/WatchlistButton";
import { toNavigationSymbol } from "@/lib/symbol-navigation";
import { useRouter } from "next/navigation";
import { Kbd } from "@/components/ui/kbd";

function SkeletonRows() {
  return (
    <div className="px-2 py-2 space-y-1">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-2 py-2.5">
          <Skeleton className="h-4 w-4 rounded" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-7 w-7 rounded-md" />
        </div>
      ))}
    </div>
  );
}

export default function SearchCommand({ renderAs = 'button', label = 'Add stock', showShortcut = false, initialStocks, className = '' }: SearchCommandProps) {
  const [open, setOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [loading, setLoading] = useState(false)
  const [stocks, setStocks] = useState<StockWithWatchlistStatus[]>(initialStocks || []);
  const { recent, add: addRecent, clear: clearRecent } = useRecentSearches();
  const router = useRouter();

  const isSearchMode = !!searchTerm.trim();
  const displayStocks = isSearchMode ? stocks : stocks.slice(0, 10);
  const showRecent = !isSearchMode && recent.length > 0;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen(v => !v)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const handleSearch = useCallback(async () => {
    if (!isSearchMode) return setStocks(initialStocks);

    setLoading(true)
    try {
      const results = await searchStocks(searchTerm.trim());
      setStocks(results);
    } catch {
      setStocks([])
    } finally {
      setLoading(false)
    }
  }, [initialStocks, isSearchMode, searchTerm]);

  const debouncedSearch = useDebounce(handleSearch, 300);

  useEffect(() => {
    debouncedSearch();
  }, [debouncedSearch, searchTerm]);

  const handleSelectStock = (item?: RecentSearch) => {
    if (item) addRecent(item);
    setOpen(false);
    setSearchTerm("");
    setStocks(initialStocks);
  }

  /**
   * Hands the current query to the full results page. Without this the palette
   * is the only way in and `/search` exists purely for crawlers — which is how
   * it ended up in the sitemap without ever being built.
   */
  const goToResultsPage = () => {
    const query = searchTerm.trim();
    setOpen(false);
    setSearchTerm("");
    setStocks(initialStocks);
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
  };

  return (
    <>
      {/* Was a <span onClick>, which no keyboard or screen-reader user could
          reach. All three variants are real buttons now. */}
      {renderAs === 'icon' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Search stocks"
          className={`flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-tint-strong hover:text-gray-100 ${className}`}
        >
          <SearchIcon className="h-5 w-5" />
        </button>
      ) : renderAs === 'text' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`flex cursor-pointer items-center gap-2 transition-colors ${className || 'search-trigger-text'}`}
        >
          <SearchIcon className="h-4 w-4 opacity-70" />
          <span className="truncate">{label}</span>
          {showShortcut && (
            <Kbd className="ml-auto hidden border border-hairline bg-surface-2 px-1.5 text-[10px] text-gray-500 xl:inline-flex">
              ⌘K
            </Kbd>
          )}
        </button>
      ) : (
        <Button onClick={() => setOpen(true)} className="search-trigger-button">
          {label}
        </Button>
      )}
      <CommandDialog open={open} onOpenChange={setOpen} className="search-panel">
        <div className="search-panel-field">
          <CommandInput value={searchTerm} onValueChange={setSearchTerm} placeholder="Search stocks..." className="search-panel-input" />
          {loading && <Loader2 className="search-panel-spinner" />}
        </div>
        <CommandList className="search-panel-list">
          {loading ? (
            <SkeletonRows />
          ) : (
            <>
              {/* Recent searches (only when not actively searching) */}
              {showRecent && (
                <ul>
                  <div className="search-section-heading flex items-center justify-between pr-2">
                    <span className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" /> Recent
                    </span>
                    <button
                      type="button"
                      onClick={clearRecent}
                      className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
                    >
                      Clear
                    </button>
                  </div>
                  {recent.map((item) => {
                    const isCrypto = item.type === 'Crypto';
                    const basePath = isCrypto ? '/crypto' : '/stocks';
                    return (
                      <li key={`recent-${item.symbol}`} className="search-result-row">
                        <Link
                          href={`${basePath}/${item.symbol}`}
                          onClick={() => handleSelectStock(item)}
                          className="search-result-link"
                        >
                          <Clock className="h-4 w-4 text-gray-500" />
                          <div className="flex-1 min-w-0">
                            <div className="search-result-name truncate">{item.name}</div>
                            <div className="text-sm text-gray-500 truncate">
                              {item.symbol}{item.exchange ? ` | ${item.exchange}` : ''}
                            </div>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}

              {displayStocks?.length === 0 ? (
                <div className="search-panel-empty">
                  {isSearchMode ? 'No results found' : 'No stocks available'}
                </div>
              ) : (
                <ul>
                  <div className="search-section-heading">
                    {isSearchMode ? 'Search results' : 'Popular stocks'}
                    {` `}({displayStocks?.length || 0})
                  </div>
                  {displayStocks.filter(s => s.symbol).map((stock, index) => {
                    const navigationSymbol = toNavigationSymbol(stock);
                    const uniqueKey = `${stock.exchange}:${stock.symbol}-${index}`;
                    const isCrypto = stock.type === 'Crypto';
                    const basePath = isCrypto ? '/crypto' : '/stocks';

                    return (
                      <li key={uniqueKey} className="search-result-row flex items-center">
                        <Link
                          href={`${basePath}/${navigationSymbol}`}
                          onClick={() => handleSelectStock({
                            symbol: navigationSymbol,
                            name: stock.name,
                            exchange: stock.exchange,
                            type: stock.type,
                          })}
                          className="search-result-link flex-1 min-w-0"
                        >
                          <TrendingUp className="h-4 w-4 text-gray-500" />
                          <div className="flex-1 min-w-0">
                            <div className="search-result-name truncate">{stock.name}</div>
                            <div className="text-sm text-gray-500 truncate">
                              {stock.symbol} | {stock.exchange} | {stock.type}
                            </div>
                          </div>
                        </Link>
                        {/* Star toggle — adds/removes without leaving search */}
                        <div className="pl-2 pr-1 shrink-0">
                          <WatchlistButton
                            symbol={navigationSymbol}
                            company={stock.name}
                            type="icon"
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="border-t border-hairline p-1.5">
                <button
                  type="button"
                  onClick={goToResultsPage}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-gray-400 transition-colors hover:bg-tint-strong hover:text-gray-100"
                >
                  <SearchIcon className="h-4 w-4 shrink-0" />
                  {isSearchMode ? (
                    <span className="truncate">
                      See all results for <span className="text-gray-100">{searchTerm.trim()}</span>
                    </span>
                  ) : (
                    <span>Browse all stocks</span>
                  )}
                </button>
              </div>
            </>
          )}
        </CommandList>
      </CommandDialog>
    </>
  )
}
