export const marketSearchFilters = [
  { value: "all", label: "All" },
  { value: "stocks", label: "Stocks & funds" },
  { value: "crypto", label: "Crypto" },
] as const;

export type MarketSearchFilter = (typeof marketSearchFilters)[number]["value"];

export function marketSearchFilter(value?: string): MarketSearchFilter {
  return value === "stocks" || value === "crypto" ? value : "all";
}

export function marketSearchHref(query: string, filter: MarketSearchFilter) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (filter !== "all") params.set("asset", filter);
  return params.size ? `/search?${params}` : "/search";
}

export const popularCryptoSymbols: StockWithWatchlistStatus[] = [
  ["BTC", "Bitcoin"], ["ETH", "Ethereum"], ["SOL", "Solana"],
  ["XRP", "XRP"], ["BNB", "BNB"], ["DOGE", "Dogecoin"],
].map(([symbol, name]) => ({ symbol: `${symbol}-USD`, name, exchange: "Multi-venue", type: "Crypto", isInWatchlist: false }));

export function matchesMarketFilter(type: string | undefined, filter: MarketSearchFilter): boolean {
  if (filter === "all") return true;
  return filter === "crypto" ? type === "Crypto" : !type || type === "Stock" || type === "ETF";
}
