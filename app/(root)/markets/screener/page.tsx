import type { Metadata } from "next";
import Link from "next/link";
import TrackedScreener from "@/components/markets/TrackedScreener";
import MarketContext from "@/components/markets/MarketContext";
import { buildMetadata } from "@/lib/seo";
import { getMyWatchlistSymbols } from "@/lib/actions/watchlist.actions";
import { getMyPaperPositionSymbols } from "@/lib/actions/paperTrading.actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildMetadata({
  title: "Stock Screener",
  description: "Screen stocks by market cap, P/E, EPS, technical indicators, and sector performance.",
  path: "/markets/screener",
});

export default async function ScreenerPage() {
  const [watchlistSymbols, holdingSymbols] = await Promise.all([
    getMyWatchlistSymbols(),
    getMyPaperPositionSymbols(),
  ]);

  return (
    <div className="mx-auto w-full max-w-[1600px] px-0 pb-16 pt-4 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
      <header className="mb-4 px-4 sm:mb-5 sm:px-0">
        <div className="mb-2 text-xs text-text-muted">
          <Link href="/markets" className="hover:text-text-primary transition-colors">Markets</Link> / Screener
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">Stock Screener</h1>
          <span className="text-[9px] text-text-muted sm:text-xs">Real-time technical & fundamental scanning</span>
        </div>
        <p className="mt-1.5 text-[10px] leading-[1.45] text-text-secondary sm:text-sm sm:leading-normal">
          Scan and filter global stocks across valuation, dividends, profitability, performance, and key technical indicators. Click any ticker to view its individual analysis page.
        </p>
      </header>
      <div className="px-4 sm:px-0"><MarketContext /></div>
      <div className="mt-3 sm:mt-4">
        <TrackedScreener
          watchlistSymbols={watchlistSymbols}
          holdingSymbols={holdingSymbols}
        />
      </div>
    </div>
  );
}
