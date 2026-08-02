import type { Metadata } from "next";
import Link from "next/link";
import { getMovers, isMoverCategory, type MoverCategory } from "@/lib/markets/screener";
import MoversTable from "@/components/markets/MoversTable";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import TradingViewWidget from "@/components/TradingViewWidget";
import { HEATMAP_WIDGET_CONFIG } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Market Movers & Screener",
  description:
    "The day's biggest gainers, losers and most actively traded stocks, plus the crypto market and a live S&P 500 heatmap.",
  alternates: { canonical: "/markets" },
};

const TABS: { value: MoverCategory; label: string; blurb: string }[] = [
  { value: "gainers", label: "Gainers", blurb: "Biggest percentage gains in the trading day." },
  { value: "losers", label: "Losers", blurb: "Biggest percentage falls in the trading day." },
  { value: "actives", label: "Most active", blurb: "Highest traded volume today." },
  { value: "crypto", label: "Crypto", blurb: "The largest cryptocurrencies by market cap." },
];

/**
 * Market discovery.
 *
 * Until now the only way to find a symbol was to already know its ticker and
 * search for it — there was no browse surface anywhere in the app.
 *
 * The tab is a URL parameter rather than client state so each view is
 * linkable and separately indexable.
 */
const MarketsPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) => {
  const requested = (await searchParams).tab ?? null;
  const active: MoverCategory = isMoverCategory(requested) ? requested : "gainers";
  const activeTab = TABS.find((t) => t.value === active)!;

  // Rendered server-side so the first paint has real rows; `MoversTable` then
  // keeps them fresh. A failure here must not take the page down — the client
  // poll will retry on its own.
  let initialMovers: Awaited<ReturnType<typeof getMovers>> = [];
  try {
    initialMovers = await getMovers(active);
  } catch (error) {
    console.error("[markets] initial movers failed", error);
  }

  return (
    <div className="page-shell pb-16">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
          Market movers
        </h1>
        <p className="mt-1.5 text-sm text-gray-400">{activeTab.blurb}</p>
      </header>

      <nav aria-label="Mover categories" className="mb-4 flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.value}
            href={`/markets?tab=${tab.value}`}
            aria-current={tab.value === active ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
              tab.value === active
                ? "bg-tint-strong text-gray-100"
                : "text-gray-400 hover:bg-tint-strong hover:text-gray-100"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {/* Keyed on the category so switching tabs remounts rather than briefly
          showing the previous tab's rows under the new heading. */}
      <MoversTable key={active} category={active} initialMovers={initialMovers} />

      <div className="mt-6 sm:mt-8">
        <Panel className="widget-frame">
          <PanelHeader title="Stock Heatmap" subtitle="S&P 500 by sector & market cap" />
          <PanelBody height="lg">
            <TradingViewWidget
              scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-stock-heatmap.js"
              config={HEATMAP_WIDGET_CONFIG}
              className="h-full w-full"
              hideAttribution
            />
          </PanelBody>
        </Panel>
      </div>
    </div>
  );
};

export default MarketsPage;
