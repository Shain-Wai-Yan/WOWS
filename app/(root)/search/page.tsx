import type { Metadata } from "next";
import Link from "next/link";
import { Search as SearchIcon } from "lucide-react";
import { searchStocks } from "@/lib/actions/finnhub.actions";
import { toNavigationSymbol } from "@/lib/symbol-navigation";
import WatchlistButton from "@/components/WatchlistButton";
import SearchForm from "@/components/search/SearchForm";
import SymbolLogo from "@/components/SymbolLogo";
import { marketSearchFilter, marketSearchFilters, marketSearchHref, popularCryptoSymbols } from "@/lib/market-search";

/**
 * Full-page search results.
 *
 * `/search` was listed in the sitemap and in the nav but had never been built —
 * the nav entry is intercepted into the ⌘K palette, so the URL itself returned
 * a 404 to anyone (or any crawler) who followed it.
 *
 * The palette remains the primary way to search. This page exists so the URL
 * resolves, so a query is linkable and shareable, and so results are indexable.
 */

type SearchPageProps = {
  searchParams: Promise<{ q?: string; asset?: string }>;
};

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const query = (await searchParams).q?.trim();

  if (!query) {
    return {
      title: "Search markets",
      description:
        "Search stocks, ETFs and crypto across markets and open an interactive chart for the instrument you find.",
      alternates: { canonical: "/search" },
    };
  }

  return {
    title: `${query} — search results`,
    description: `Instruments matching “${query}” on WOWS. Open a chart, add to your watchlist, or practise a trade.`,
    alternates: { canonical: `/search?q=${encodeURIComponent(query)}` },
  };
}

const SearchPage = async ({ searchParams }: SearchPageProps) => {
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const filter = marketSearchFilter(params.asset);

  // With no query this returns the popular-symbol profiles, which is a better
  // empty state than a blank page and costs nothing extra to render.
  const matches = await searchStocks(query || undefined, filter);
  const results = !query && filter === "all" ? [...matches, ...popularCryptoSymbols] : matches;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 pb-16 sm:px-6 sm:py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
          {query ? `Results for “${query}”` : "Search markets"}
        </h1>
        <p className="mt-1.5 text-sm text-gray-400">
          {query
            ? `${results.length} ${results.length === 1 ? "match" : "matches"} across global exchanges.`
            : "Find stocks, funds and crypto by ticker or name."}
        </p>
      </header>

      <SearchForm key={`${filter}:${query}`} initialQuery={query} filter={filter} />
      <nav aria-label="Asset filter" className="mt-3 flex flex-wrap gap-1.5">
        {marketSearchFilters.map(({ value, label }) => (
          <Link key={value} href={marketSearchHref(query, value)} aria-current={filter === value ? "page" : undefined} className="rounded-full border border-transparent px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-surface-2 aria-[current=page]:border-hairline-strong aria-[current=page]:bg-surface-2 aria-[current=page]:text-text-primary">
            {label}
          </Link>
        ))}
      </nav>

      {results.length === 0 ? (
        <div className="panel mt-8 items-center px-6 py-16 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-hairline bg-surface-2">
            <SearchIcon className="h-6 w-6 text-gray-500" />
          </div>
          <h2 className="mb-1.5 text-lg font-semibold text-gray-100">No matches</h2>
          <p className="max-w-sm text-sm text-gray-400">
            Nothing matched “{query}”. Try the ticker instead of the company name, or check
            the spelling.
          </p>
        </div>
      ) : (
        <>
          <p className="mb-3 mt-8 text-xs font-medium uppercase tracking-wider text-gray-500">
            {query ? "Search results" : filter === "crypto" ? "Popular crypto" : filter === "stocks" ? "Popular stocks" : "Popular markets"}
          </p>
          <ul className="panel">
            {results.map((stock, index) => {
              const navigationSymbol = toNavigationSymbol(stock);
              const isCrypto = stock.type === "Crypto";
              const basePath = isCrypto ? "/crypto" : "/stocks";

              return (
                <li
                  key={`${stock.exchange}:${stock.symbol}-${index}`}
                  className="group flex items-center gap-2 border-b border-hairline transition-colors last:border-b-0 hover:bg-tint-strong"
                >
                  <Link
                    href={`${basePath}/${encodeURIComponent(navigationSymbol)}`}
                    prefetch={false}
                    className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3"
                  >
                    <SymbolLogo symbol={navigationSymbol} type={stock.type} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="truncate text-sm font-bold tracking-tight text-gray-100 transition-colors group-hover:text-accent-ink">
                          {stock.symbol}
                        </span>
                        <span className="shrink-0 rounded border border-hairline px-1.5 py-px text-[10px] font-medium uppercase tracking-wider text-gray-500">
                          {stock.exchange}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-gray-500">
                        {stock.name}
                      </span>
                    </span>
                  </Link>
                  <div className="shrink-0 pr-3">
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
        </>
      )}
    </div>
  );
};

export default SearchPage;
