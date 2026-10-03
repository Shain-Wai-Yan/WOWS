import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarClock,
  CalendarRange,
  Clock,
  Landmark,
  Percent,
  Wallet,
} from "lucide-react";
import { buildMetadata, breadcrumbJsonLd, corporationJsonLd, jsonLdGraph } from "@/lib/seo";
import {
  exchangeCodeFor,
  exchangeDisplayName,
  formatForTVWidgets,
  tickerFor,
} from "@/lib/seo/symbol-format";
import { isCuratedSymbol, SYMBOL_UNIVERSE } from "@/lib/seo/symbol-universe";
import {
  exchangeSessions,
  parseSession,
  exchangeTimezones,
  getMarketStatus,
  normalizeExchange,
} from "@/lib/exchange-metadata";
import { getStockQuote, getCompanyProfile, getKeyMetrics, getNews } from "@/lib/actions/finnhub.actions";
import TradingViewWidget from "@/components/TradingViewWidget";
import AdvancedStockChart from "@/components/AdvancedStockChart";
import StockNews from "@/components/StockNews";
import ChartingLibraryPreload from "@/components/ChartingLibraryPreload";
import SymbolLogo from "@/components/SymbolLogo";
import WatchlistButton from "@/components/WatchlistButton";
import TradeButton from "@/components/trade/TradeButton";
import AlertButton from "@/components/alerts/AlertButton";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import EarningsBadge from "@/components/market/EarningsBadge";
import {
  TECHNICAL_ANALYSIS_WIDGET_CONFIG,
  COMPANY_PROFILE_WIDGET_CONFIG,
  COMPANY_FINANCIALS_WIDGET_CONFIG,
} from "@/lib/constants";

interface StockDetailsPageProps {
  params: Promise<{ symbol: string }>;
}

/**
 * Pre-builds only the curated universe (`lib/seo/symbol-universe.ts`).
 *
 * Every other symbol still renders — `dynamicParams` defaults to true, and
 * nothing below gates the page itself — it just isn't built ahead of time and
 * `generateMetadata` marks it `noindex`. See the universe file for why the
 * split exists.
 */
export async function generateStaticParams() {
  return SYMBOL_UNIVERSE.map((symbol) => ({ symbol }));
}

/** Best-effort quote + profile fetch shared by `generateMetadata` and the page
 *  body. Both `getStockQuote` and `getCompanyProfile` already degrade to
 *  `null` on failure — Yahoo and Finnhub both go down independently of each
 *  other often enough that the page has to keep working with only one, or
 *  neither.
 *
 *  FINNHUB IS ONLY CONSULTED FOR US LISTINGS. Its `/stock/profile2` is keyed
 *  on bare US tickers, so the previous version — which passed
 *  `tickerFor(apiSymbol)`, i.e. the symbol with its exchange suffix removed —
 *  did not get "no result" for a foreign listing. It got a *different real
 *  company that happens to own that ticker in the US*: `/stocks/MC.PA` (LVMH,
 *  Paris) rendered as Moelis & Co, `/stocks/OR.PA` (L'Oréal) as OR Royalties.
 *  Wrong company name, wrong description, wrong `Corporation` JSON-LD, on a
 *  page whose URL says otherwise.
 *
 *  Yahoo's `longName` is exchange-correct for every symbol it resolves, so it
 *  is the name source for anything suffixed. That costs the Finnhub-only
 *  fields (sector, IPO date, market cap, P/E) on foreign listings — a page
 *  with fewer, right numbers, instead of more, wrong ones — and saves two
 *  upstream requests that could only ever have returned something misleading. */
const loadSymbolData = cache(async (apiSymbol: string) => {
  const ticker = tickerFor(apiSymbol);
  // `tickerFor` strips a recognised exchange suffix; an unchanged symbol means
  // there was none, which is what "US listing" means everywhere in this app.
  const isUsListing = ticker === apiSymbol.toUpperCase();

  const [quote, profile, metrics] = await Promise.all([
    getStockQuote(apiSymbol).catch(() => null),
    isUsListing ? getCompanyProfile(ticker).catch(() => null) : null,
    isUsListing ? getKeyMetrics(ticker).catch(() => null) : null,
  ]);
  return { quote, profile, metrics };
});

export async function generateMetadata({ params }: StockDetailsPageProps): Promise<Metadata> {
  let raw = (await params)?.symbol;
  try {
    raw = decodeURIComponent(raw || '');
  } catch {
    // Malformed URI sequence
  }

  if (!raw || raw === "undefined") {
    return { title: "Stock not found", robots: { index: false, follow: true } };
  }

  const symbol = raw.toUpperCase();
  const { quote, profile } = await loadSymbolData(symbol);

  // Finnhub first for US listings (it carries the fuller legal name), Yahoo
  // otherwise — see `loadSymbolData` for why Finnhub is not consulted at all
  // for suffixed symbols.
  const companyName = profile?.name ?? quote?.longName;
  const exchangeName = exchangeDisplayName(exchangeCodeFor(symbol));

  const title = companyName
    ? `${companyName} (${symbol}) Stock Price, Chart & Financials`
    : `${symbol} — stock price, chart & financials`;

  const description = quote
    ? `${companyName ?? symbol} (${symbol}) is trading at ${quote.price.toFixed(2)} ${quote.currency} on ${exchangeName}, ${quote.changePercent >= 0 ? "up" : "down"} ${Math.abs(quote.changePercent).toFixed(2)}% today. Live chart, technical analysis and financials on WOWS.`
    : `Live ${symbol} price, interactive candlestick and baseline charts, technical analysis, company profile and financials on WOWS.`;

  return buildMetadata({
    title,
    description,
    path: `/stocks/${symbol}`,
    // Curated symbols are the pages worth Google's crawl budget and worth
    // showing up in the sitemap; the rest stay reachable — this is a tool, not
    // a walled directory — but out of the index. See symbol-universe.ts.
    noindex: !isCuratedSymbol(symbol),
  });
}

/** Formats a raw number as a compact currency-agnostic magnitude ("2.98T",
 *  "412.6B") — market caps span twelve orders of magnitude across the symbols
 *  this page can render, and a bare digit string is unreadable at that range. */
function formatMagnitude(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  return value.toLocaleString("en-US");
}

/** A short, entirely factual summary built from whatever of the quote and
 *  profile actually resolved — never fabricated, and openly partial when a
 *  source failed rather than padded to hit a length. */
function buildSummary(params: {
  symbol: string;
  ticker: string;
  companyName?: string;
  exchangeCode: string;
  quote: Awaited<ReturnType<typeof getStockQuote>>;
  profile: Awaited<ReturnType<typeof getCompanyProfile>>;
}): string {
  const { symbol, ticker, companyName, exchangeCode, quote, profile } = params;
  const exchangeName = exchangeDisplayName(exchangeCode);
  const name = companyName ?? symbol;
  const sentences: string[] = [];

  if (quote) {
    sentences.push(
      `${name} (${ticker}) trades on ${exchangeName} in ${quote.currency}, last at ${quote.price.toFixed(2)} — ${quote.changePercent >= 0 ? "up" : "down"} ${Math.abs(quote.changePercent).toFixed(2)}% on the day.`,
    );
  } else {
    sentences.push(`${name} (${ticker}) trades on ${exchangeName}.`);
  }

  if (profile?.industry) {
    sentences.push(
      `It operates in the ${profile.industry.toLowerCase()} sector${profile.country ? `, headquartered in ${profile.country}` : ""}${profile.ipo ? `, and has traded publicly since its ${profile.ipo} IPO` : ""}.`,
    );
  }

  const session = exchangeSessions[normalizeExchange(exchangeCode)];
  const timezone = exchangeTimezones[normalizeExchange(exchangeCode)];
  if (session && session !== "24x7" && timezone) {
    // Rendered from the parsed segments rather than by slicing fixed offsets
    // out of the string. The venues that break for lunch carry two segments
    // ("0900-1130,1230-1530"), and the old slice read only the first — which
    // would have told every reader of a Tokyo page that the exchange shuts at
    // 11:30 and never reopens.
    const clock = (minutes: number) =>
      `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    const spans = parseSession(session).map((s) => `${clock(s.open)}–${clock(s.close)}`);
    if (spans.length > 0) {
      sentences.push(
        `Regular trading hours on ${exchangeName} run ${spans.join(" and ")} local time.`,
      );
    }
  }

  return sentences.join(" ");
}

export default async function StockDetails({ params }: StockDetailsPageProps) {
  const resolvedParams = await params;
  let rawSymbol = resolvedParams?.symbol;
  try {
    rawSymbol = decodeURIComponent(rawSymbol || '');
  } catch {
    // Malformed URI sequence
  }

  if (!rawSymbol || rawSymbol === "undefined") {
    return (
      <div className="page-shell flex flex-col items-center justify-center gap-3 py-24 text-center">
        <h2 className="text-xl font-semibold text-gray-100">Invalid stock symbol</h2>
        <p className="text-sm text-gray-500">
          Please try searching for a different ticker.
        </p>
      </div>
    );
  }

  const apiSymbol = rawSymbol.toUpperCase();
  const widgetSymbol = formatForTVWidgets(apiSymbol);
  const ticker = tickerFor(apiSymbol);
  const exchangeCode = exchangeCodeFor(apiSymbol);
  const [symbolData, stockNews] = await Promise.all([
    loadSymbolData(apiSymbol),
    getNews([ticker]).catch(() => []),
  ]);
  const { quote, profile, metrics } = symbolData;
  // Finnhub first for US listings (it carries the fuller legal name), Yahoo
  // otherwise — see `loadSymbolData` for why Finnhub is not consulted at all
  // for suffixed symbols.
  const companyName = profile?.name ?? quote?.longName;
  const displayTitle = companyName ? `${companyName} (${ticker})` : apiSymbol;
  const up = (quote?.changePercent ?? 0) >= 0;

  const summary = buildSummary({ symbol: apiSymbol, ticker, companyName, exchangeCode, quote, profile });
  const marketStatus = getMarketStatus(exchangeCode);

  // Single source for the stat tiles, rendered twice below — a dense scroll
  // strip on mobile, a bordered grid from `sm:` up — so the two layouts can
  // never drift out of sync with each other. Each carries an icon: nine bare
  // numbers in a row read as a spreadsheet, nine numbers each anchored to a
  // small glyph read as a dashboard.
  const stats: Array<{ label: string; value: string; icon: LucideIcon; glossarySlug?: string }> = [
    quote?.dayHigh != null && quote?.dayLow != null && {
      label: "Day range",
      value: `${quote.dayLow.toFixed(2)}–${quote.dayHigh.toFixed(2)}`,
      icon: Activity,
    },
    quote?.fiftyTwoWeekHigh != null && quote?.fiftyTwoWeekLow != null && {
      label: "52-week range",
      value: `${quote.fiftyTwoWeekLow.toFixed(2)}–${quote.fiftyTwoWeekHigh.toFixed(2)}`,
      icon: CalendarRange,
      glossarySlug: "52-week-range",
    },
    quote?.volume != null && {
      label: "Volume",
      value: formatMagnitude(quote.volume),
      icon: BarChart3,
      glossarySlug: "volume",
    },
    profile?.marketCapitalization != null && {
      label: "Market cap",
      value: `${formatMagnitude(profile.marketCapitalization * 1_000_000)} ${profile.currency}`,
      icon: Landmark,
      glossarySlug: "market-cap",
    },
    metrics?.peTTM != null && {
      label: "P/E (TTM)",
      value: metrics.peTTM.toFixed(2),
      icon: Percent,
      glossarySlug: "pe-ratio",
    },
    metrics?.epsTTM != null && {
      label: "EPS (TTM)",
      value: metrics.epsTTM.toFixed(2),
      icon: Wallet,
      glossarySlug: "eps",
    },
    metrics?.dividendYieldAnnual != null && {
      label: "Dividend yield",
      value: `${metrics.dividendYieldAnnual.toFixed(2)}%`,
      icon: Percent,
      glossarySlug: "dividend-yield",
    },
    profile?.industry && { label: "Sector", value: profile.industry, icon: Building2 },
    profile?.ipo && { label: "IPO date", value: profile.ipo, icon: CalendarClock },
  ].filter((stat): stat is { label: string; value: string; icon: LucideIcon; glossarySlug?: string } =>
    Boolean(stat),
  );

  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Markets", path: "/markets/gainers" },
      { name: displayTitle, path: `/stocks/${apiSymbol}` },
    ]),
    corporationJsonLd({
      name: companyName ?? apiSymbol,
      tickerSymbol: ticker,
      url: profile?.weburl,
      description: summary,
    }),
  );

  return (
    <div className="page-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      {/* This route and the dashboard are the only two that load the 2.1MB
          self-hosted charting library, so the preload hint lives with them
          rather than in the `(root)` layout. */}
      <ChartingLibraryPreload />

      {/* ── Breadcrumb, matching the BreadcrumbList above ── */}
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-gray-500">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/" className="transition-colors hover:text-gray-300">Home</Link></li>
          <li aria-hidden>/</li>
          <li><Link href="/markets/gainers" className="transition-colors hover:text-gray-300">Markets</Link></li>
          <li aria-hidden>/</li>
          <li className="truncate text-gray-400" aria-current="page">{apiSymbol}</li>
        </ol>
      </nav>

      {/* ── Symbol overview panel ──
          Replaces the embedded "symbol info" TradingView widget. That iframe
          and this panel were showing the same numbers — price, change, market
          cap — as two disconnected surfaces on the same page, one of them
          opaque to a crawler. This is server-rendered, carries a company
          logo, and is what Google receives on first fetch rather than only
          after the widgets hydrate.

          Built on `Panel` rather than a bespoke card so it carries the exact
          border, radius and shadow-elev-1 the Candlestick and Technical
          Analysis panels below it use — before this it was a plain div with
          its own ad-hoc chrome, and the seam between "our panel" and "the
          panels next to it" showed. The header strip reuses `panel-head`'s
          classes for the same reason. */}
      <Panel className="mb-4 sm:mb-6">
        <div className="panel-head flex-col items-stretch gap-3 xs:flex-row xs:items-center xs:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            {/* The FULL symbol, not `ticker`. The logo CDN keys on the
                exchange-suffixed form — `BMW.DE.png` and `2454.TW.png` are
                real logos there — so stripping the suffix first turned every
                international listing into a 404 and a monogram plate. */}
            <SymbolLogo symbol={apiSymbol} size="lg" className="shrink-0" />
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-tight text-gray-100 sm:text-xl">
                {displayTitle}
              </h1>
              <EarningsBadge symbol={apiSymbol} />
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="truncate text-xs text-gray-500">
                  {exchangeDisplayName(exchangeCode)} · {widgetSymbol}
                </p>
                {/* Market-hours badge. Reuses the pulsing-dot language from
                    the "Live" chip on /markets — open gets the same animated
                    green dot, closed gets a plain static one, so "this number
                    is moving right now" reads the same way everywhere in the
                    app rather than inventing a second visual vocabulary for
                    it here. */}
                {marketStatus && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${
                      marketStatus.isOpen
                        ? "border-green-500/20 bg-green-500/10 text-green-400"
                        : "border-hairline bg-surface-2 text-gray-500"
                    }`}
                    title={marketStatus.detail}
                  >
                    {marketStatus.isOpen ? (
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-60" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-green-400" />
                      </span>
                    ) : (
                      <Clock className="h-2.5 w-2.5" aria-hidden />
                    )}
                    {marketStatus.label}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <TradeButton symbol={apiSymbol} />
            <AlertButton symbol={apiSymbol} company={companyName ?? apiSymbol} />
            <WatchlistButton symbol={apiSymbol} company={companyName ?? apiSymbol} type="compact" />
          </div>
        </div>

        {/* A faint tint of the day's colour behind the price — the one purely
            decorative touch in the panel, and a cheap one: no image, no extra
            request, just a gradient that quietly agrees with the up/down
            badge instead of sitting on a flat surface like everything else. */}
        <div
          className={`p-3 sm:p-6 ${
            quote
              ? up
                ? "bg-gradient-to-b from-green-500/[0.06] to-transparent"
                : "bg-gradient-to-b from-red-500/[0.06] to-transparent"
              : ""
          }`}
        >
          {quote && (
            <div className="flex flex-wrap items-baseline gap-2.5 sm:gap-3">
              <span className="tnum text-3xl font-bold leading-none text-gray-100 sm:text-5xl">
                {quote.price.toFixed(2)}
              </span>
              <span className="text-sm font-medium text-gray-500">{quote.currency}</span>
              <span
                className={`tnum inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold ${
                  up ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"
                }`}
              >
                {up ? <ArrowUpRight className="h-4 w-4" aria-hidden /> : <ArrowDownRight className="h-4 w-4" aria-hidden />}
                {up ? "+" : ""}
                {quote.change.toFixed(2)} ({up ? "+" : ""}
                {quote.changePercent.toFixed(2)}%)
              </span>
              {marketStatus && (
                <span className="text-xs text-gray-500">{marketStatus.detail}</span>
              )}
            </div>
          )}

          {/* Mobile: a `<details>` disclosure rather than an always-open
              paragraph — the full write-up plus a six-stat grid was pushing
              the chart (the reason anyone opened this page) two, three
              scrolls down on a phone. Collapsed content in a native
              `<details>` is not hidden from Google — it's been indexed since
              2018 — so this loses none of the crawlable text, only the
              default screen space on a small viewport. From `sm:` up there's
              room to just show it. */}
          <details className="mt-3 sm:hidden">
            <summary className="cursor-pointer text-xs font-medium text-gray-500 select-none">
              About {ticker}
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-gray-400">{summary}</p>
          </details>
          <p className="mt-4 hidden max-w-3xl text-sm leading-relaxed text-gray-400 sm:block">{summary}</p>

          {stats.length > 0 && (
            <>
              {/* Mobile: one dense, swipeable row instead of a stacked grid —
                  every stat is still in the HTML, just laid out horizontally
                  rather than costing a row of vertical space each. */}
              <dl className="scroll-x scroll-x-fade mt-3 gap-2 sm:hidden">
                {stats.map(({ label, value, icon: Icon }) => (
                  <div
                    key={label}
                    className="flex shrink-0 items-center gap-2 rounded-lg border border-hairline bg-surface-2 px-2.5 py-1.5"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-gray-500" aria-hidden />
                    <div>
                      <dt className="whitespace-nowrap text-[10px] text-gray-500">{label}</dt>
                      <dd className="tnum whitespace-nowrap text-xs font-semibold text-gray-100">{value}</dd>
                    </div>
                  </div>
                ))}
              </dl>

              <dl className="mt-5 hidden grid-cols-3 gap-3 sm:grid lg:grid-cols-6">
                {stats.map(({ label, value, icon: Icon, glossarySlug }) => (
                  <div
                    key={label}
                    className="group rounded-lg border border-hairline bg-surface-2 px-3 py-2.5 transition-colors hover:border-hairline-strong"
                  >
                    <dt className="flex items-center gap-1.5 text-[11px] text-gray-500">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-gray-500 transition-colors group-hover:text-accent-ink" aria-hidden />
                      {/* Linked to the glossary where a term has one — "P/E
                          (TTM)" means nothing to a first-time visitor without
                          it, and this is the one place on the page that
                          number is defined rather than just displayed. */}
                      {glossarySlug ? (
                        <Link href={`/glossary/${glossarySlug}`} className="truncate underline decoration-dotted underline-offset-2 hover:text-gray-300">
                          {label}
                        </Link>
                      ) : (
                        <span className="truncate">{label}</span>
                      )}
                    </dt>
                    <dd className="tnum mt-1 truncate text-sm font-semibold text-gray-100">{value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
      </Panel>

      {/* ── Main grid: charts left, analysis right ── */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-5">

        {/* Left: charts & profile — full width on mobile, 3/5 on xl */}
        <div className="flex flex-col gap-4 sm:gap-6 xl:col-span-3">
          <Panel>
            <PanelHeader title="Candlestick Chart" />
            <PanelBody height="lg">
              <AdvancedStockChart
                symbol={apiSymbol}
                style={1}
                containerId="tv_candle_chart"
                className="h-full"
              />
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Baseline Chart" />
            <PanelBody height="md">
              <AdvancedStockChart
                symbol={apiSymbol}
                style={10}
                containerId="tv_baseline_chart"
                className="h-full"
              />
            </PanelBody>
          </Panel>

          {/* Company Profile moved below the second chart */}
          <Panel className="widget-frame">
            <PanelHeader title="Company Profile" />
            <PanelBody className="h-[460px]">
              <TradingViewWidget
                scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-symbol-profile.js"
                config={COMPANY_PROFILE_WIDGET_CONFIG(widgetSymbol)}
                className="h-full w-full"
                hideAttribution
                fallbackLabel="Company profile"
              />
            </PanelBody>
          </Panel>
        </div>

        {/* Right: market coverage & analysis widgets — full width on mobile, 2/5 on xl */}
        <div className="flex flex-col gap-4 sm:gap-6 xl:col-span-2">
          {/* Market Coverage in small container beside charts */}
          <StockNews articles={stockNews} symbol={ticker} />

          {/* Technical Analysis moved down below Market Coverage */}
          <Panel className="widget-frame">
            <PanelHeader title="Technical Analysis" subtitle="Oscillators, moving averages & summary" />
            <PanelBody className="h-[440px]">
              <TradingViewWidget
                scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js"
                config={TECHNICAL_ANALYSIS_WIDGET_CONFIG(widgetSymbol)}
                className="h-full w-full"
                hideAttribution
                fallbackLabel="Technical analysis"
              />
            </PanelBody>
          </Panel>

          <Panel className="widget-frame">
            <PanelHeader title="Financials" subtitle="Income statement & balance sheet" />
            <PanelBody className="h-[620px] sm:h-[800px]">
              <TradingViewWidget
                scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-financials.js"
                config={COMPANY_FINANCIALS_WIDGET_CONFIG(widgetSymbol)}
                className="h-full w-full"
                hideAttribution
                fallbackLabel="Financials"
              />
            </PanelBody>
          </Panel>
        </div>
      </div>

      {/* ── Internal links ──
          A symbol page had almost no outbound links before this — nothing to
          send either a reader or a crawler on to related content. The compare
          link uses the query-string route rather than /compare/[pair]'s
          pretty path; proxy.ts 301s it there once that route ships, so this
          doesn't need editing again when it does. */}
      <div className="mt-6 flex flex-wrap gap-2 border-t border-hairline pt-6 sm:mt-8">
        <Link
          href={`/compare?symbols=${apiSymbol},${apiSymbol === "MSFT" ? "AAPL" : "MSFT"}`}
          className="rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
        >
          Compare {apiSymbol} with another symbol
        </Link>
        <Link
          href="/markets/gainers"
          className="rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
        >
          Today&apos;s market movers
        </Link>
      </div>
    </div>
  );
}
