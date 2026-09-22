import Link from "next/link";
import { connection } from "next/server";
import { getMovers, type Mover, type MoverCategory } from "@/lib/markets/screener";
import MoversTable from "@/components/markets/MoversTable";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import TradingViewWidget from "@/components/TradingViewWidget";
import { HEATMAP_WIDGET_CONFIG, STATIC_TICKER_CONFIG } from "@/lib/constants";
import { absoluteUrl, breadcrumbJsonLd, jsonLdGraph } from "@/lib/seo";

/**
 * Market discovery, shared by every `/markets/[tab]`.
 *
 * Until this existed the only way to find a symbol was to already know its
 * ticker and search for it — there was no browse surface anywhere in the
 * app. Each tab keeps its own URL rather than living behind client state, so
 * a specific view (today's losers, the most active names) is linkable and
 * separately indexable — that is the entire reason this is a route per tab
 * instead of one page with a toggle.
 */

export const TABS: { value: MoverCategory; label: string; blurb: string }[] = [
  { value: "gainers", label: "Gainers", blurb: "Biggest percentage gains in the trading day." },
  { value: "losers", label: "Losers", blurb: "Biggest percentage falls in the trading day." },
  { value: "actives", label: "Most active", blurb: "Highest traded volume today." },
  { value: "crypto", label: "Crypto", blurb: "The largest cryptocurrencies by market cap." },
];

export default async function MarketsView({ active }: { active: MoverCategory }) {
  const activeTab = TABS.find((t) => t.value === active)!;

  // This is intentionally request-time data. Calling `connection` before the
  // Yahoo request prevents a misleading build-time "dynamic server usage"
  // error while preserving the live first paint and client refresh.
  await connection();

  // Rendered server-side so the first paint has real rows; `MoversTable` then
  // keeps them fresh. A failure here must not take the page down — the client
  // poll will retry on its own.
  let initialMovers: Mover[] = [];
  try {
    initialMovers = await getMovers(active);
  } catch (error) {
    console.error("[markets] initial movers failed", error);
  }

  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Markets", path: "/markets/gainers" },
      { name: activeTab.label, path: `/markets/${active}` },
    ]),
    {
      "@type": "ItemList",
      name: `${activeTab.label} — WOWS`,
      description: activeTab.blurb,
      itemListElement: initialMovers.slice(0, 25).map((mover, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: mover.name,
        url: absoluteUrl(`/stocks/${mover.symbol}`),
      })),
    },
  );

  return (
    <div className="page-shell pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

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
            {activeTab.label === "Crypto" ? "Crypto market movers" : `Market ${activeTab.label.toLowerCase()}`}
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

      {/* Segmented control. Rendered as links to the pretty path directly —
          not the old `?tab=` form — so switching tabs from inside the page
          doesn't cost a redirect hop through proxy.ts. */}
      <nav
        aria-label="Mover categories"
        className="mb-4 inline-flex w-full gap-1 overflow-x-auto rounded-xl border border-hairline bg-surface-2 p-1 sm:w-auto"
      >
        {TABS.map((tab) => {
          const isActive = tab.value === active;
          return (
            <Link
              key={tab.value}
              href={`/markets/${tab.value}`}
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

      <div className="mb-4">
        <Link href="/markets/screener" className="inline-flex rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-3.5 py-2 text-sm font-semibold text-yellow-300 transition hover:bg-yellow-500/15">
          Open tracked-symbol screener
        </Link>
      </div>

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
}
