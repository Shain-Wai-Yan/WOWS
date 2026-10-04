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
        <div className="neu-card p-8 rounded-3xl max-w-md w-full border border-[var(--neu-rim)] shadow-lg">
          <h2 className="text-xl font-bold font-mono text-text-primary">Invalid stock symbol</h2>
          <p className="mt-2 text-xs sm:text-sm font-mono text-text-muted">
            Please check the ticker symbol and try again.
          </p>
          <div className="mt-5">
            <Link
              href="/markets/gainers"
              className="inline-flex items-center gap-2 rounded-xl neu-btn px-4 py-2 text-xs font-mono font-bold text-amber-500"
            >
              Explore Markets
            </Link>
          </div>
        </div>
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

      {/* ── Breadcrumb ── */}
      <nav aria-label="Breadcrumb" className="mb-4">
        <ol className="inline-flex flex-wrap items-center gap-2 rounded-2xl neu-inset-sm px-3.5 py-1.5 text-xs font-mono">
          <li>
            <Link href="/" className="text-text-muted hover:text-amber-500 transition-colors">
              Home
            </Link>
          </li>
          <li className="text-text-muted/40" aria-hidden>/</li>
          <li>
            <Link href="/markets/gainers" className="text-text-muted hover:text-amber-500 transition-colors">
              Markets
            </Link>
          </li>
          <li className="text-text-muted/40" aria-hidden>/</li>
          <li className="font-bold text-amber-500" aria-current="page">
            {apiSymbol}
          </li>
        </ol>
      </nav>

      {/* ── Symbol overview panel (Compact Neumorphic) ── */}
      <Panel className="mb-4 sm:mb-6 neu-card">
        <div className="panel-head flex-col items-stretch gap-3 xs:flex-row xs:items-center xs:justify-between p-3.5 sm:p-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="neu-card-sm p-1 rounded-xl border border-[var(--neu-rim)]/80 shrink-0">
              <SymbolLogo symbol={apiSymbol} size="lg" className="rounded-lg shrink-0" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg sm:text-xl font-bold tracking-tight text-text-primary">
                  {displayTitle}
                </h1>
                <EarningsBadge symbol={apiSymbol} />
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="truncate text-xs font-mono text-text-muted">
                  {exchangeDisplayName(exchangeCode)} · {widgetSymbol}
                </p>
                {marketStatus && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-mono font-semibold tracking-wide uppercase ${
                      marketStatus.isOpen
                        ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                        : "border-[var(--neu-rim)] bg-[var(--neu-surface-sunken)] text-text-muted"
                    }`}
                    title={marketStatus.detail}
                  >
                    {marketStatus.isOpen ? (
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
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

        {/* Price & metrics body */}
        <div
          className={`p-3.5 sm:p-5 ${
            quote
              ? up
                ? "bg-gradient-to-b from-emerald-500/[0.04] to-transparent"
                : "bg-gradient-to-b from-rose-500/[0.04] to-transparent"
              : ""
          }`}
        >
          {quote && (
            <div className="flex flex-wrap items-baseline gap-2.5 sm:gap-3">
              <span className="tnum text-3xl font-extrabold leading-none text-text-primary sm:text-4xl font-mono tracking-tight">
                {quote.price.toFixed(2)}
              </span>
              <span className="text-xs sm:text-sm font-mono font-bold text-text-muted uppercase tracking-wider">{quote.currency}</span>
              <span
                className={`tnum inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs sm:text-sm font-bold font-mono border shadow-2xs ${
                  up
                    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                    : "border-rose-500/30 bg-rose-500/15 text-rose-400"
                }`}
              >
                {up ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /> : <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />}
                {up ? "+" : ""}
                {quote.change.toFixed(2)} ({up ? "+" : ""}
                {quote.changePercent.toFixed(2)}%)
              </span>
              {marketStatus && (
                <span className="text-xs font-mono text-text-muted">{marketStatus.detail}</span>
              )}
            </div>
          )}

          {/* Description */}
          <details className="mt-3 sm:hidden">
            <summary className="cursor-pointer text-xs font-mono font-medium text-text-muted select-none">
              About {ticker}
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-text-secondary">{summary}</p>
          </details>
          <p className="mt-3 hidden max-w-4xl text-xs sm:text-sm leading-relaxed text-text-secondary sm:block">{summary}</p>

          {stats.length > 0 && (
            <>
              {/* Mobile: horizontal scrollable strip */}
              <dl className="scroll-x scroll-x-fade mt-3 gap-2 sm:hidden">
                {stats.map(({ label, value, icon: Icon }) => (
                  <div
                    key={label}
                    className="neu-card-sm flex shrink-0 items-center gap-2 rounded-xl border border-[var(--neu-rim)]/80 px-2.5 py-1.5"
                  >
                    <div className="neu-inset-sm flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-text-muted">
                      <Icon className="h-3 w-3" aria-hidden />
                    </div>
                    <div>
                      <dt className="whitespace-nowrap text-[9px] font-mono uppercase tracking-wider text-text-muted">{label}</dt>
                      <dd className="tnum whitespace-nowrap text-xs font-bold font-mono text-text-primary">{value}</dd>
                    </div>
                  </div>
                ))}
              </dl>

              {/* Tablet & Desktop: Compact 6-col grid */}
              <dl className="mt-4 hidden grid-cols-3 gap-2.5 sm:grid lg:grid-cols-6">
                {stats.map(({ label, value, icon: Icon, glossarySlug }) => (
                  <div
                    key={label}
                    className="neu-card-sm group rounded-xl border border-[var(--neu-rim)]/70 px-3 py-2 transition-all hover:border-amber-500/35"
                  >
                    <dt className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-text-muted truncate">
                      <Icon className="h-3 w-3 shrink-0 text-text-muted transition-colors group-hover:text-amber-500" aria-hidden />
                      {glossarySlug ? (
                        <Link href={`/glossary/${glossarySlug}`} className="truncate underline decoration-dotted underline-offset-2 hover:text-amber-500 transition-colors">
                          {label}
                        </Link>
                      ) : (
                        <span className="truncate">{label}</span>
                      )}
                    </dt>
                    <dd className="tnum mt-1 truncate text-xs sm:text-sm font-bold font-mono text-text-primary">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
      </Panel>

      {/* ── Main grid rows: symmetrical pairs with dashboard double-layer containers ── */}
      <div className="space-y-4 sm:space-y-6">

        {/* ── Row 1: Primary Candlestick Chart (Left) + Market Coverage (Right) ── */}
        <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-5 items-stretch">
          <div className="xl:col-span-3 flex flex-col">
            <Panel className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border h-full flex flex-col overflow-hidden min-h-[460px] sm:min-h-[540px] xl:h-[695px] xl:max-h-[695px]">
              <PanelHeader
                title="Candlestick Chart"
                subtitle="Primary interactive technical chart with indicators"
              />
              <PanelBody className="pt-1.5 sm:pt-2 flex-1 min-h-0">
                <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                  <AdvancedStockChart
                    symbol={apiSymbol}
                    style={1}
                    containerId="tv_candle_chart"
                    className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                  />
                </div>
              </PanelBody>
            </Panel>
          </div>

          <div className="xl:col-span-2 flex flex-col">
            <StockNews
              articles={stockNews}
              symbol={ticker}
              className="h-full min-h-[460px] sm:min-h-[540px] xl:h-[695px] xl:max-h-[695px]"
            />
          </div>
        </div>

        {/* ── Row 2: Baseline & Momentum Chart (Left) + Technical Analysis Gauge (Right) ── */}
        <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-5 items-stretch">
          <div className="xl:col-span-3 flex flex-col">
            <Panel className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border h-full flex flex-col overflow-hidden">
              <PanelHeader
                title="Baseline & Trend Chart"
                subtitle="Momentum baseline relative to reference price"
              />
              <PanelBody className="pt-1.5 sm:pt-2 flex-1 min-h-[400px] sm:min-h-[460px]">
                <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                  <AdvancedStockChart
                    symbol={apiSymbol}
                    style={10}
                    containerId="tv_baseline_chart"
                    className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                  />
                </div>
              </PanelBody>
            </Panel>
          </div>

          <div className="xl:col-span-2 flex flex-col">
            <Panel className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border h-full flex flex-col overflow-hidden">
              <PanelHeader
                title="Technical Analysis"
                subtitle="Oscillators, moving averages & summary"
              />
              <PanelBody className="pt-1.5 sm:pt-2 flex-1 min-h-[400px] sm:min-h-[460px]">
                <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                  <TradingViewWidget
                    scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js"
                    config={TECHNICAL_ANALYSIS_WIDGET_CONFIG(widgetSymbol)}
                    className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                    hideAttribution
                    fallbackLabel="Technical analysis"
                  />
                </div>
              </PanelBody>
            </Panel>
          </div>
        </div>

        {/* ── Row 3: Corporate Profile (Left) + Financial Statements (Right) ── */}
        <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-5 items-stretch">
          <div className="xl:col-span-3 flex flex-col">
            <Panel className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border h-full flex flex-col overflow-hidden">
              <PanelHeader
                title="Company Profile"
                subtitle="Corporate structure, leadership & operations"
              />
              <PanelBody className="pt-1.5 sm:pt-2 flex-1 min-h-[580px] sm:min-h-[660px]">
                <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                  <TradingViewWidget
                    scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-symbol-profile.js"
                    config={COMPANY_PROFILE_WIDGET_CONFIG(widgetSymbol)}
                    className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                    hideAttribution
                    fallbackLabel="Company profile"
                  />
                </div>
              </PanelBody>
            </Panel>
          </div>

          <div className="xl:col-span-2 flex flex-col">
            <Panel className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border h-full flex flex-col overflow-hidden">
              <PanelHeader
                title="Financials"
                subtitle="Income statement & balance sheet"
              />
              <PanelBody className="pt-1.5 sm:pt-2 flex-1 min-h-[580px] sm:min-h-[660px]">
                <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                  <TradingViewWidget
                    scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-financials.js"
                    config={COMPANY_FINANCIALS_WIDGET_CONFIG(widgetSymbol)}
                    className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                    hideAttribution
                    fallbackLabel="Financials"
                  />
                </div>
              </PanelBody>
            </Panel>
          </div>
        </div>
      </div>

      {/* ── Internal links ── */}
      <div className="mt-8 flex flex-wrap gap-2.5 border-t border-[var(--neu-rim-dark)]/25 pt-6">
        <Link
          href={`/compare?symbols=${apiSymbol},${apiSymbol === "MSFT" ? "AAPL" : "MSFT"}`}
          className="rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 px-4 py-2 text-xs font-mono font-medium text-text-secondary transition-all hover:border-amber-500/40 hover:text-amber-500 shadow-xs cursor-pointer"
        >
          Compare {apiSymbol} with another symbol
        </Link>
        <Link
          href="/markets/gainers"
          className="rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 px-4 py-2 text-xs font-mono font-medium text-text-secondary transition-all hover:border-amber-500/40 hover:text-amber-500 shadow-xs cursor-pointer"
        >
          Today&apos;s market movers
        </Link>
      </div>
    </div>
  );
}
