import Link from "next/link";
import { connection } from "next/server";
import { ListFilter } from "lucide-react";
import { getMovers, type Mover, type MoverCategory } from "@/lib/markets/screener";
import MoversTable from "@/components/markets/MoversTable";
import TradingViewWidget from "@/components/TradingViewWidget";
import { HEATMAP_WIDGET_CONFIG, CRYPTO_HEATMAP_WIDGET_CONFIG, STATIC_TICKER_CONFIG } from "@/lib/constants";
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
  const isCrypto = active === "crypto";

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
      <div className="mb-6 overflow-hidden rounded-2xl border border-[var(--neu-rim)] neu-card p-1 sm:p-1.5 shadow-lg">
        <div className="overflow-hidden rounded-xl neu-inset-sm border border-[var(--neu-rim-dark)]">
          <TradingViewWidget
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-tickers.js"
            config={STATIC_TICKER_CONFIG}
            height={76}
          />
        </div>
      </div>

      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <span className="neu-inset-sm h-6 w-1.5 rounded-full bg-brand-400 shrink-0 block" aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
              {activeTab.label === "Crypto" ? "Crypto market movers" : `Market ${activeTab.label.toLowerCase()}`}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full neu-pill-inset px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-500 dark:text-emerald-400 border border-[var(--neu-rim-dark)]">
              {/* Two-layer dot: a soft pulsing halo behind a solid core, so the
                  "live" cue reads at a glance without the whole dot blinking. */}
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              </span>
              Live
            </span>
          </div>
          <p className="mt-2 text-sm text-text-muted">{activeTab.blurb}</p>
        </div>

        <div>
          <Link
            href="/markets/screener"
            className="neu-btn inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 to-amber-600/10 px-4 py-2 text-sm font-semibold text-accent-ink hover:border-amber-500/50 hover:from-amber-500/20 hover:to-amber-600/20 transition-all shadow-sm"
          >
            <ListFilter className="h-4 w-4" />
            <span>Open tracked-symbol screener</span>
          </Link>
        </div>
      </header>

      {/* Segmented control rail. Rendered as links to the pretty path directly —
          not the old `?tab=` form — so switching tabs from inside the page
          doesn't cost a redirect hop through proxy.ts. */}
      <nav
        aria-label="Mover categories"
        className="mb-5 inline-flex w-full items-center gap-1.5 overflow-x-auto rounded-2xl neu-inset-sm border border-[var(--neu-rim-dark)] p-1.5 sm:w-auto scrollbar-none"
      >
        {TABS.map((tab) => {
          const isActive = tab.value === active;
          return (
            <Link
              key={tab.value}
              href={`/markets/${tab.value}`}
              aria-current={isActive ? "page" : undefined}
              className={`flex-1 whitespace-nowrap rounded-xl px-4 py-2 text-center text-sm font-medium transition-all sm:flex-none ${
                isActive
                  ? "neu-convex font-bold text-accent-ink shadow-sm"
                  : "text-text-muted hover:text-text-primary hover:bg-[var(--neu-surface-raised)]/40"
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

      <div className="mt-3 flex items-center gap-2 text-xs text-text-muted">
        <span className="neu-inset-sm inline-flex h-4 w-4 items-center justify-center rounded-full border border-[var(--neu-rim-dark)] text-[9px] font-mono">
          ℹ
        </span>
        <span>Refreshes every minute while this tab is in front. Data may be delayed.</span>
      </div>

      {/* Neumorphic Heatmap Console */}
      <div className="mt-8 sm:mt-12">
        <section className="neu-card border border-[var(--neu-rim)] rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl p-1.5 sm:p-2 bg-[var(--neu-surface)]">
          {/* Tactile console header strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-3.5 border-b border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] rounded-t-xl sm:rounded-t-2xl shadow-xs">
            <div className="min-w-0 flex items-center gap-3">
              <span className="neu-inset-sm h-6 w-1.5 rounded-full bg-brand-400 shrink-0 block" aria-hidden="true" />
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-text-primary tracking-tight">
                    {isCrypto ? "Crypto Market Heatmap" : "Stock Market Heatmap"}
                  </h2>
                  <span className="neu-pill-inset px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider text-accent-ink border border-[var(--neu-rim-dark)]">
                    {isCrypto ? "CRYPTO" : "S&P 500"}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-text-muted mt-0.5">
                  {isCrypto
                    ? "Top digital assets sized by market cap and coloured by 24h change"
                    : "S&P 500 sectors sized by market cap and coloured by price performance"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="neu-inset-sm inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-mono text-text-muted border border-[var(--neu-rim-dark)]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]" />
                <span>INTERACTIVE ZOOM</span>
              </span>
            </div>
          </div>

          {/* Debossed display well */}
          <div className="p-1 sm:p-1.5 pt-2 sm:pt-2.5">
            <div className="relative overflow-hidden rounded-xl sm:rounded-2xl neu-inset-sm border border-[var(--neu-rim-dark)] shadow-[inset_3px_3px_10px_var(--neu-shadow-dark),inset_-3px_-3px_10px_var(--neu-shadow-light)] h-[440px] sm:h-[540px] lg:h-[600px] w-full">
              <TradingViewWidget
                scriptUrl={
                  isCrypto
                    ? "https://s3.tradingview.com/external-embedding/embed-widget-crypto-coins-heatmap.js"
                    : "https://s3.tradingview.com/external-embedding/embed-widget-stock-heatmap.js"
                }
                config={isCrypto ? CRYPTO_HEATMAP_WIDGET_CONFIG : HEATMAP_WIDGET_CONFIG}
                className="h-full w-full"
                hideAttribution
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
