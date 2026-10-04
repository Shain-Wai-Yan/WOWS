import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarRange,
  Clock,
  Globe2,
} from "lucide-react";
import { buildMetadata, breadcrumbJsonLd, corporationJsonLd, jsonLdGraph } from "@/lib/seo";
import {
  exchangeCodeFor,
  exchangeDisplayName,
} from "@/lib/seo/symbol-format";
import { isCuratedSymbol } from "@/lib/seo/symbol-universe";
import {
  getMarketStatus,
} from "@/lib/exchange-metadata";
import { getStockQuote } from "@/lib/actions/finnhub.actions";
import { getCryptoMarketCap } from "@/lib/actions/crypto-market.actions";
import AdvancedStockChart from "@/components/AdvancedStockChart";
import ChartingLibraryPreload from "@/components/ChartingLibraryPreload";
import SymbolLogo from "@/components/SymbolLogo";
import WatchlistButton from "@/components/WatchlistButton";
import TradeButton from "@/components/trade/TradeButton";
import AlertButton from "@/components/alerts/AlertButton";
import CryptoTradingPanels from "@/components/crypto/CryptoTradingPanels";
import CryptoNewsFeed from "@/components/crypto/CryptoNewsFeed";
import CryptoTechnicalAnalysis from "@/components/crypto/CryptoTechnicalAnalysis";
import { findCryptoAsset } from "@/lib/market-engine/crypto-pulse";
import { isCryptoVenue, type CryptoVenue } from "@/lib/market-engine/types";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";

interface StockDetailsPageProps {
  params: Promise<{ symbol: string }>;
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
  const [quote, cryptoMarketData] = await Promise.all([
    getStockQuote(apiSymbol).catch(() => null),
    getCryptoMarketCap(apiSymbol).catch(() => null),
  ]);
  return { quote, cryptoMarketData };
});

export async function generateMetadata({ params }: StockDetailsPageProps): Promise<Metadata> {
  const raw = (await params)?.symbol;

  if (!raw || raw === "undefined") {
    return { title: "Stock not found", robots: { index: false, follow: true } };
  }

  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {}

  const symbol = decoded.toUpperCase();
  const clean = symbol.replace(/^(BINANCE|OKX|COINBASE|BYBIT|BITGET|KRAKEN):/i, '').replace(/[-/_]/g, '');
  let base = clean;
  let quoteAsset = "USDT";
  if (clean === "USDC") {
    base = "USDC";
    quoteAsset = "USDT";
  } else if (clean === "USDT") {
    base = "USDT";
    quoteAsset = "USD";
  } else if (clean.length > 4 && clean.endsWith("USDT")) {
    base = clean.slice(0, -4);
    quoteAsset = "USDT";
  } else if (clean.length > 4 && clean.endsWith("USDC")) {
    base = clean.slice(0, -4);
    quoteAsset = "USDC";
  } else if (clean.length > 3 && clean.endsWith("USD")) {
    base = clean.slice(0, -3);
    quoteAsset = "USD";
  }
  const querySymbol = `${base}-${quoteAsset}`;
  const [{ quote }, pulseAsset] = await Promise.all([
    loadSymbolData(querySymbol),
    findCryptoAsset(base).catch(() => null),
  ]);

  const effectivePrice = quote?.price ?? pulseAsset?.price;
  const effectiveChange = quote?.changePercent ?? pulseAsset?.change24h;
  const effectiveExchange = pulseAsset?.primaryVenue ?? quote?.fullExchangeName ?? exchangeDisplayName(exchangeCodeFor(symbol));

  const title = `${base}/${quoteAsset} Crypto Price, Chart & News`;

  const description = effectivePrice != null
    ? `${base} is trading at ${effectivePrice < 0.01 ? effectivePrice.toFixed(6) : effectivePrice.toFixed(2)} ${quoteAsset} on ${effectiveExchange}, ${effectiveChange != null ? (effectiveChange >= 0 ? "up" : "down") + " " + Math.abs(effectiveChange).toFixed(2) + "% today." : ""} Live chart, technical analysis and news on WOWS.`
    : `Live ${base}/${quoteAsset} price, interactive candlestick and baseline charts, technical analysis, and latest crypto news on WOWS.`;

  return buildMetadata({
    title,
    description,
    path: `/crypto/${encodeURIComponent(decoded.toLowerCase())}`,
    noindex: !isCuratedSymbol(symbol),
  });
}

function formatCoinPrice(price: number): string {
  if (price >= 1000) {
    return price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (price >= 1) return price.toFixed(4);
  if (price >= 0.001) return price.toFixed(6);
  return price.toFixed(8);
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
  base: string;
  quoteAsset: string;
  exchangeCode: string;
  quote: { price: number; changePercent: number; currency: string } | null;
}): string {
  const { base, quoteAsset, exchangeCode, quote } = params;
  const exchangeName = exchangeDisplayName(exchangeCode);
  const sentences: string[] = [];

  const displayName = `${base}/${quoteAsset}`;

  if (quote) {
    sentences.push(
      `${displayName} trades continuously on ${exchangeName} in ${quote.currency}, last at ${formatCoinPrice(quote.price)} — ${quote.changePercent >= 0 ? "up" : "down"} ${Math.abs(quote.changePercent).toFixed(2)}% over the last 24 hours.`,
    );
  } else {
    sentences.push(`${displayName} trades continuously on ${exchangeName}.`);
  }

  return sentences.join(" ");
}

export default async function CryptoDetails({ params }: StockDetailsPageProps) {
  const resolvedParams = await params;
  const rawSymbol = resolvedParams?.symbol;

  if (!rawSymbol || rawSymbol === "undefined") {
    return (
      <div className="page-shell flex flex-col items-center justify-center gap-3 py-24 text-center">
        <div className="neu-card p-8 rounded-3xl max-w-md w-full border border-[var(--neu-rim)] shadow-lg">
          <h2 className="text-xl font-bold font-mono text-text-primary">Invalid crypto symbol</h2>
          <p className="mt-2 text-xs sm:text-sm font-mono text-text-muted">
            Please check the crypto ticker symbol and try again.
          </p>
          <div className="mt-5">
            <Link
              href="/crypto-dashboard"
              className="inline-flex items-center gap-2 rounded-xl neu-btn px-4 py-2 text-xs font-mono font-bold text-amber-500"
            >
              Explore Crypto Markets
            </Link>
          </div>
        </div>
      </div>
    );
  }

  let decoded = rawSymbol;
  try {
    decoded = decodeURIComponent(rawSymbol);
  } catch {}

  const apiSymbol = decoded.toUpperCase();

  // 1. Resolve asset from Market Pulse engine (supports Binance, OKX, Bitget, Kraken, Bybit)
  let clean = apiSymbol;
  let requestedExchange: string | null = null;
  if (apiSymbol.includes(":")) {
    const parts = apiSymbol.split(":");
    requestedExchange = parts[0];
    clean = parts[1];
  }
  clean = clean.replace(/[-/_]/g, "");

  let base = clean;
  let quoteAsset = "USDT";
  if (clean === "USDC") {
    base = "USDC";
    quoteAsset = requestedExchange === "COINBASE" || requestedExchange === "KRAKEN" ? "USD" : "USDT";
  } else if (clean === "USDT") {
    base = "USDT";
    quoteAsset = requestedExchange === "COINBASE" || requestedExchange === "KRAKEN" ? "USD" : "USDC";
  } else if (clean.length > 4 && clean.endsWith("USDT")) {
    base = clean.slice(0, -4);
    quoteAsset = "USDT";
  } else if (clean.length > 4 && clean.endsWith("USDC")) {
    base = clean.slice(0, -4);
    quoteAsset = "USDC";
  } else if (clean.length > 3 && clean.endsWith("USD")) {
    base = clean.slice(0, -3);
    quoteAsset = "USD";
  }

  const querySymbol = `${base}-${quoteAsset}`;

  const [pulseAsset, { quote: rawQuote, cryptoMarketData: rawMarketData }] = await Promise.all([
    findCryptoAsset(base).catch(() => null),
    loadSymbolData(querySymbol),
  ]);

  const exchangeCode =
    requestedExchange ||
    pulseAsset?.primaryVenue?.toUpperCase() ||
    (rawQuote?.fullExchangeName ? rawQuote.fullExchangeName.toUpperCase() : null) ||
    "BINANCE";

  const pulseVenue = pulseAsset?.primaryVenue?.toLowerCase() ?? '';
  const resolvedVenue = exchangeCode.toLowerCase();
  const primaryVenue: CryptoVenue = isCryptoVenue(requestedExchange?.toLowerCase() ?? '')
    ? (requestedExchange!.toLowerCase() as CryptoVenue)
    : isCryptoVenue(pulseVenue)
      ? pulseVenue
      : isCryptoVenue(resolvedVenue)
        ? resolvedVenue
        : 'binance';

  const widgetSymbol = `${exchangeCode}:${base}${quoteAsset}`;
  const displayTitle = `${base}/${quoteAsset}`;
  const ticker = apiSymbol;

  // Synthesize quote from Market Pulse if Yahoo/Finnhub fails (as is typical for altcoins/meme coins)
  const quote = rawQuote ?? (pulseAsset ? {
    symbol: widgetSymbol,
    price: pulseAsset.price,
    change: (pulseAsset.price * pulseAsset.change24h) / 100,
    changePercent: pulseAsset.change24h,
    volume: pulseAsset.volume24h,
    currency: quoteAsset,
    dayHigh: pulseAsset.high24h,
    dayLow: pulseAsset.low24h,
    fiftyTwoWeekHigh: undefined,
    fiftyTwoWeekLow: undefined,
    fullExchangeName: pulseAsset.primaryVenue,
  } : null);

  const cryptoMarketData = rawMarketData ?? (pulseAsset?.marketCap ? {
    marketCap: pulseAsset.marketCap,
    currency: 'USD',
  } : null);

  const up = (quote?.changePercent ?? 0) >= 0;

  const summary = buildSummary({ base, quoteAsset, exchangeCode, quote });
  const marketStatus = getMarketStatus(exchangeCode);

  // Single source for the stat tiles, rendered twice below — a dense scroll
  // strip on mobile, a bordered grid from `sm:` up — so the two layouts can
  // never drift out of sync with each other. Each carries an icon: nine bare
  // numbers in a row read as a spreadsheet, nine numbers each anchored to a
  // small glyph read as a dashboard.
  const stats: Array<{ label: string; value: string; icon: LucideIcon; glossarySlug?: string }> = [
    quote?.dayHigh != null && quote?.dayLow != null && {
      label: "Day range",
      value: `${formatCoinPrice(quote.dayLow)}–${formatCoinPrice(quote.dayHigh)}`,
      icon: Activity,
    },
    quote?.fiftyTwoWeekHigh != null && quote?.fiftyTwoWeekLow != null && {
      label: "52-week range",
      value: `${formatCoinPrice(quote.fiftyTwoWeekLow)}–${formatCoinPrice(quote.fiftyTwoWeekHigh)}`,
      icon: CalendarRange,
      glossarySlug: "52-week-range",
    },
    quote?.volume != null && {
      label: "Volume",
      value: formatMagnitude(quote.volume),
      icon: BarChart3,
      glossarySlug: "volume",
    },
    cryptoMarketData?.marketCap != null && {
      label: "Market cap",
      value: `${formatMagnitude(cryptoMarketData.marketCap)} ${cryptoMarketData.currency}`,
      icon: Globe2,
    },
  ].filter((stat): stat is { label: string; value: string; icon: LucideIcon; glossarySlug?: string } =>
    Boolean(stat),
  );

  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Markets", path: "/markets/gainers" },
      { name: displayTitle, path: `/crypto/${encodeURIComponent(decoded.toLowerCase())}` },
    ]),
    corporationJsonLd({
      name: displayTitle,
      tickerSymbol: ticker,
      description: summary,
    }),
  );

  return (
    <div className="w-full max-w-[1600px] mx-auto px-0 sm:px-6 lg:px-8 py-2 sm:py-8 lg:py-10">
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
            <Link href="/crypto-dashboard" className="text-text-muted hover:text-amber-500 transition-colors">
              Crypto Markets
            </Link>
          </li>
          <li className="text-text-muted/40" aria-hidden>/</li>
          <li className="font-bold text-amber-500" aria-current="page">
            {displayTitle}
          </li>
        </ol>
      </nav>

      {/* ── Symbol overview panel (Compact Neumorphic) ── */}
      <Panel className="mb-4 sm:mb-6 neu-card">
        <div className="panel-head flex-col items-stretch gap-3 xs:flex-row xs:items-center xs:justify-between p-3.5 sm:p-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="neu-card-sm p-1 rounded-xl border border-[var(--neu-rim)]/80 shrink-0">
              <SymbolLogo
                symbol={querySymbol}
                type="crypto"
                size="lg"
                circular
                logoUrl={pulseAsset?.logoUrl || `https://static.okx.com/cdn/oksupport/asset/currency/icon/${encodeURIComponent(base.toLowerCase())}.png`}
                className="shrink-0 rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg sm:text-xl font-bold tracking-tight text-text-primary">
                  {displayTitle}
                </h1>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <p className="truncate text-xs font-mono text-text-muted">
                  {exchangeDisplayName(exchangeCode)} · {widgetSymbol}
                </p>
                {pulseAsset?.venues && pulseAsset.venues.length > 1 ? (
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/10 text-amber-500 border border-amber-500/25"
                    title={`Traded across ${pulseAsset.venues.join(', ')}`}
                  >
                    Traded across {pulseAsset.venues.join(', ')}
                  </span>
                ) : pulseAsset?.primaryVenue ? (
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[var(--neu-surface-sunken)] text-text-muted border border-[var(--neu-rim)]"
                    title={`Primary venue ${pulseAsset.primaryVenue}`}
                  >
                    Traded on {pulseAsset.primaryVenue}
                  </span>
                ) : null}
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
            <TradeButton symbol={widgetSymbol} assetType="crypto" />
            <AlertButton symbol={widgetSymbol} company={displayTitle} />
            <WatchlistButton symbol={widgetSymbol} company={displayTitle} type="compact" />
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
                {formatCoinPrice(quote.price)}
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
                {quote.price >= 1 ? quote.change.toFixed(2) : quote.change.toFixed(6)} ({up ? "+" : ""}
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

              {/* Tablet & Desktop: Compact 4-col grid */}
              <dl className="mt-4 hidden grid-cols-2 gap-2.5 sm:grid sm:grid-cols-4 lg:grid-cols-4">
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

      {/* ── Main grid: charts & technical analysis (left), news & trading panels (right) ── */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-5 items-start">

        {/* Left column: Candlestick Chart, Baseline Chart, Technical Analysis sitting below */}
        <div className="flex flex-col gap-4 sm:gap-6 xl:col-span-3">
          {/* Chart 1: Candlestick */}
          <Panel className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border flex flex-col overflow-hidden h-[460px] sm:h-[540px] xl:h-[700px] xl:max-h-[700px]">
            <PanelHeader
              title="Candlestick Chart"
              subtitle="Primary interactive technical chart with indicators"
            />
            <PanelBody className="pt-1.5 sm:pt-2 flex-1 min-h-0">
              <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                <AdvancedStockChart
                  symbol={widgetSymbol}
                  style={1}
                  containerId="tv_candle_chart"
                  className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                />
              </div>
            </PanelBody>
          </Panel>

          {/* Chart 2: Baseline */}
          <Panel className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border flex flex-col overflow-hidden h-[380px] sm:h-[460px] xl:h-[550px] xl:max-h-[550px]">
            <PanelHeader
              title="Baseline Chart"
              subtitle="Momentum baseline relative to reference price"
            />
            <PanelBody className="pt-1.5 sm:pt-2 flex-1 min-h-0">
              <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                <AdvancedStockChart
                  symbol={widgetSymbol}
                  style={10}
                  containerId="tv_baseline_chart"
                  className="h-full w-full rounded-lg sm:rounded-xl overflow-hidden"
                />
              </div>
            </PanelBody>
          </Panel>

          {/* Technical Analysis: sitting below the two charts */}
          <Panel className="neu-card p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border flex flex-col overflow-hidden h-auto min-h-[440px] xl:h-[520px] xl:max-h-[520px]">
            <PanelHeader
              title="Technical Analysis"
              subtitle="Oscillators, moving averages & summary"
            />
            <PanelBody className="pt-1.5 sm:pt-2 flex-1 min-h-0 overflow-hidden">
              <div className="neu-well h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 sm:p-1.5 shadow-inner">
                <CryptoTechnicalAnalysis
                  base={base}
                  quote={quoteAsset}
                  venue={primaryVenue}
                />
              </div>
            </PanelBody>
          </Panel>
        </div>

        {/* Right column: news with height cap, then venues ladder, then live tape */}
        <div className="flex flex-col gap-4 sm:gap-6 xl:col-span-2">
          {/* News section with 5 news items height limit cap */}
          <CryptoNewsFeed
            symbol={base}
            initialTab="all"
            className="h-[580px] sm:h-[620px] xl:h-[700px] xl:max-h-[700px] overflow-hidden"
          />

          {/* Venues Ladder and Live Tape underneath */}
          <CryptoTradingPanels
            symbol={querySymbol}
            initialVenue={primaryVenue}
          />
        </div>
      </div>

      {/* ── Internal links ── */}
      <div className="mt-8 flex flex-wrap gap-2.5 border-t border-[var(--neu-rim-dark)]/25 pt-6">
        <Link
          href={`/compare?symbols=${base},${base === "BTC" ? "ETH" : "BTC"}`}
          className="rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 px-4 py-2 text-xs font-mono font-medium text-text-secondary transition-all hover:border-amber-500/40 hover:text-amber-500 shadow-xs cursor-pointer"
        >
          Compare {base} with {base === "BTC" ? "ETH" : "BTC"}
        </Link>
        <Link
          href="/crypto-dashboard"
          className="rounded-xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/70 px-4 py-2 text-xs font-mono font-medium text-text-secondary transition-all hover:border-amber-500/40 hover:text-amber-500 shadow-xs cursor-pointer"
        >
          Crypto Market Overview & Pulse
        </Link>
      </div>
    </div>
  );
}
