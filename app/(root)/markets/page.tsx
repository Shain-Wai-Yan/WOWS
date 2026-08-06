import type { Metadata } from "next";
import Link from "next/link";
import { getMovers, isMoverCategory, type MoverCategory } from "@/lib/markets/screener";
import MoversTable from "@/components/markets/MoversTable";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import TradingViewWidget from "@/components/TradingViewWidget";
import { HEATMAP_WIDGET_CONFIG, STATIC_TICKER_CONFIG } from "@/lib/constants";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Market Movers & Screener",
  description:
    "The day's biggest gainers, losers and most actively traded stocks, plus the crypto market and a live S&P 500 heatmap.",
  path: "/markets",
});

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
      {/* Ticker tape sets the terminal tone before the page content starts. */}
      <div className="mb-6 overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-elev-1 sm:rounded-2xl">
        <TradingViewWidget
          scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-tickers.js"
          config={STATIC_TICKER_CONFIG}
          height={76}
        />
      </div>

      <header className="mb-5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
            Market movers
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface-2 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
            {/* Two-layer dot: a soft pulsing halo behind a solid core, so the
                "live" cue reads at a glance without the whole dot blinking. */}
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-green-400" />
            </span>
            Live
          </span>
        </div>
        <p className="mt-1.5 text-sm text-gray-400">{activeTab.blurb}</p>
      </header>

      {/* Segmented control. Rendered as links so each tab keeps its own URL. */}
      <nav
        aria-label="Mover categories"
        className="mb-4 inline-flex w-full gap-1 overflow-x-auto rounded-xl border border-hairline bg-surface-2 p-1 sm:w-auto"
      >
        {TABS.map((tab) => {
          const isActive = tab.value === active;
          return (
            <Link
              key={tab.value}
              href={`/markets?tab=${tab.value}`}
              aria-current={isActive ? "page" : undefined}
              className={`flex-1 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-center text-sm font-medium transition-colors sm:flex-none ${
                isActive
                  ? "bg-surface-1 text-gray-100 shadow-elev-1"
                  : "text-gray-400 hover:text-gray-100"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {/* Keyed on the category so switching tabs remounts rather than briefly
          showing the previous tab's rows under the new heading. */}
      <MoversTable key={active} category={active} initialMovers={initialMovers} />

      <p className="mt-3 text-xs text-gray-500">
        Refreshes every minute while this tab is in front. Data may be delayed.
      </p>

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
