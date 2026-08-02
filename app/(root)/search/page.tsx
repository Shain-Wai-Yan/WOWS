import type { Metadata } from "next";
import Link from "next/link";
import { Search as SearchIcon, TrendingUp } from "lucide-react";
import { searchStocks } from "@/lib/actions/finnhub.actions";
import { toNavigationSymbol } from "@/lib/symbol-navigation";
import WatchlistButton from "@/components/WatchlistButton";
import SearchForm from "@/components/search/SearchForm";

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
  searchParams: Promise<{ q?: string }>;
};

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const query = (await searchParams).q?.trim();

  if (!query) {
    return {
      title: "Search stocks",
      description:
        "Search stocks and ETFs across global exchanges — US, Europe, Asia and beyond — and open a professional chart for any of them.",
      alternates: { canonical: "/search" },
    };
  }

  return {
    title: `${query} — search results`,
    description: `Stocks matching “${query}” on WOWS. Open a chart, add to your watchlist, or practise a trade.`,
    alternates: { canonical: `/search?q=${encodeURIComponent(query)}` },
  };
}

const SearchPage = async ({ searchParams }: SearchPageProps) => {
  const query = (await searchParams).q?.trim() ?? "";

  // With no query this returns the popular-symbol profiles, which is a better
  // empty state than a blank page and costs nothing extra to render.
  const results = await searchStocks(query || undefined);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 pb-16 sm:px-6 sm:py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
          {query ? `Results for “${query}”` : "Search stocks"}
        </h1>
        <p className="mt-1.5 text-sm text-gray-400">
          {query
            ? `${results.length} ${results.length === 1 ? "match" : "matches"} across global exchanges.`
            : "Search by ticker or company name across US, European and Asian exchanges."}
        </p>
      </header>

      <SearchForm initialQuery={query} />

      {results.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center rounded-xl border border-hairline bg-surface-1 py-16 text-center shadow-elev-1 sm:rounded-2xl">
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
          <p className="mb-3 mt-8 text-xs font-medium uppercase tracking-wide text-gray-500">
            {query ? "Search results" : "Popular stocks"}
          </p>
          <ul className="overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-elev-1 sm:rounded-2xl">
            {results.map((stock, index) => {
              const navigationSymbol = toNavigationSymbol(stock);

              return (
                <li
                  key={`${stock.exchange}:${stock.symbol}-${index}`}
                  className="flex items-center gap-2 border-b border-hairline last:border-b-0"
                >
                  <Link
                    href={`/stocks/${navigationSymbol}`}
                    className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-tint-strong"
                  >
                    <TrendingUp className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-gray-100">
                        {stock.name}
                      </span>
                      <span className="block truncate text-xs text-gray-500">
                        {stock.symbol} · {stock.exchange} · {stock.type}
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
