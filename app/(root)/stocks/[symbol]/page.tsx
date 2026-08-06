import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import TradingViewWidget from "@/components/TradingViewWidget";
import AdvancedStockChart from "@/components/AdvancedStockChart";
import ChartingLibraryPreload from "@/components/ChartingLibraryPreload";
import WatchlistButton from "@/components/WatchlistButton";
import TradeButton from "@/components/trade/TradeButton";
import AlertButton from "@/components/alerts/AlertButton";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import {
  SYMBOL_INFO_WIDGET_CONFIG,
  TECHNICAL_ANALYSIS_WIDGET_CONFIG,
  COMPANY_PROFILE_WIDGET_CONFIG,
  COMPANY_FINANCIALS_WIDGET_CONFIG,
} from "@/lib/constants";

interface StockDetailsPageProps {
  params: Promise<{
    symbol: string;
  }>;
}

/**
 * Converts API symbols (UBI.PA) to TradingView Widget format (EURONEXT:UBI)
 * This is ONLY for the external TradingView Widgets, not the Advanced Chart.
 */
const formatForTVWidgets = (symbol: string) => {
  const s = symbol.toUpperCase();

  // European Exchanges
  if (s.endsWith(".PA")) return `EURONEXT:${s.replace(".PA", "")}`;
  if (s.endsWith(".AS")) return `EURONEXT:${s.replace(".AS", "")}`;
  if (s.endsWith(".BR")) return `EURONEXT:${s.replace(".BR", "")}`;
  if (s.endsWith(".LS")) return `EURONEXT:${s.replace(".LS", "")}`;
  if (s.endsWith(".MI")) return `EURONEXT:${s.replace(".MI", "")}`;
  if (s.endsWith(".OL")) return `EURONEXT:${s.replace(".OL", "")}`;
  if (s.endsWith(".L")) return `LSE:${s.replace(".L", "")}`;
  if (s.endsWith(".DE")) return `XETR:${s.replace(".DE", "")}`;
  if (s.endsWith(".F")) return `FWB:${s.replace(".F", "")}`;
  if (s.endsWith(".VI")) return `VIE:${s.replace(".VI", "")}`;
  if (s.endsWith(".ST")) return `STO:${s.replace(".ST", "")}`;
  if (s.endsWith(".SW")) return `SIX:${s.replace(".SW", "")}`;
  if (s.endsWith(".CO")) return `CPH:${s.replace(".CO", "")}`;
  if (s.endsWith(".HE")) return `HEL:${s.replace(".HE", "")}`;
  
  // Asian Exchanges
  if (s.endsWith(".T")) return `TSE:${s.replace(".T", "")}`;
  if (s.endsWith(".HK")) return `HKEX:${s.replace(".HK", "")}`;
  if (s.endsWith(".SS")) return `SSE:${s.replace(".SS", "")}`;
  if (s.endsWith(".SZ")) return `SZSE:${s.replace(".SZ", "")}`;
  if (s.endsWith(".KS")) return `KRX:${s.replace(".KS", "")}`;
  if (s.endsWith(".TW")) return `TWSE:${s.replace(".TW", "")}`;
  if (s.endsWith(".SI")) return `SGX:${s.replace(".SI", "")}`;
  if (s.endsWith(".BK")) return `SET:${s.replace(".BK", "")}`;
  if (s.endsWith(".KL")) return `BURSA:${s.replace(".KL", "")}`;
  if (s.endsWith(".JK")) return `IDX:${s.replace(".JK", "")}`;
  
  // Americas
  if (s.endsWith(".TO")) return `TSX:${s.replace(".TO", "")}`;
  if (s.endsWith(".V")) return `TSXV:${s.replace(".V", "")}`;
  if (s.endsWith(".SA")) return `BOVESPA:${s.replace(".SA", "")}`;
  if (s.endsWith(".MX")) return `BMV:${s.replace(".MX", "")}`;
  if (s.endsWith(".BA")) return `BYMA:${s.replace(".BA", "")}`;
  
  // Other Exchanges
  if (s.endsWith(".NS")) return `NSE:${s.replace(".NS", "")}`;
  if (s.endsWith(".BO")) return `BSE:${s.replace(".BO", "")}`;
  if (s.endsWith(".TA")) return `TASE:${s.replace(".TA", "")}`;
  if (s.endsWith(".AX")) return `ASX:${s.replace(".AX", "")}`;
  if (s.endsWith(".MT")) return `MALTA:${s.replace(".MT", "")}`;

  // US stocks have no suffix
  return s;
};

/**
 * This route shipped with no metadata at all, so every symbol page inherited
 * the root layout's title, description AND its `alternates: { canonical: "/" }`
 * — meaning `/stocks/AAPL` served a canonical pointing at the homepage. Google
 * was being told, for every ticker on the site, that the page it had just
 * fetched was a duplicate of `/`.
 *
 * Phase 3.1 adds the company name, live stats and FinancialProduct schema on
 * top of this; the canonical and a symbol-specific title are the part that
 * cannot wait.
 */
export async function generateMetadata({ params }: StockDetailsPageProps): Promise<Metadata> {
  const raw = (await params)?.symbol;

  if (!raw || raw === "undefined") {
    return { title: "Stock not found", robots: { index: false, follow: true } };
  }

  const symbol = raw.toUpperCase();

  return buildMetadata({
    title: `${symbol} — stock price, chart & financials`,
    description: `Live ${symbol} price, interactive candlestick and baseline charts, technical analysis, company profile and financials on WOWS.`,
    path: `/stocks/${symbol}`,
  });
}

export default async function StockDetails({ params }: StockDetailsPageProps) {
  const resolvedParams = await params;
  const rawSymbol = resolvedParams?.symbol;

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

  return (
    <div className="page-shell">
      {/* This route and the dashboard are the only two that load the 2.1MB
          self-hosted charting library, so the preload hint lives with them
          rather than in the `(root)` layout. */}
      <ChartingLibraryPreload />

      {/* ── Page header: symbol + actions ──
          The actions stack under the ticker on narrow screens so a long
          exchange-qualified symbol can't squeeze them into an unusable width. */}
      <div className="mb-4 flex flex-col gap-3 xs:flex-row xs:items-center xs:justify-between sm:mb-6">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
            {apiSymbol}
          </h1>
          <p className="mt-0.5 truncate text-xs text-gray-500 sm:text-sm">
            {widgetSymbol}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <TradeButton symbol={apiSymbol} />
          <AlertButton symbol={apiSymbol} company={apiSymbol} />
          <WatchlistButton symbol={apiSymbol} company={apiSymbol} type="compact" />
        </div>
      </div>

      {/* ── Symbol info ticker bar ── */}
      <div className="widget-frame mb-4 overflow-hidden border border-hairline bg-surface-1 sm:mb-6">
        <TradingViewWidget
          scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-symbol-info.js"
          config={SYMBOL_INFO_WIDGET_CONFIG(widgetSymbol)}
          className="h-full w-full"
          hideAttribution
        />
      </div>

      {/* ── Main grid: charts left, analysis right ── */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-5">

        {/* Left: charts — full width on mobile, 3/5 on xl */}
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
        </div>

        {/* Right: analysis widgets — full width on mobile, 2/5 on xl */}
        <div className="flex flex-col gap-4 sm:gap-6 xl:col-span-2">
          <Panel className="widget-frame">
            <PanelHeader title="Technical Analysis" subtitle="Oscillators, moving averages & summary" />
            <PanelBody className="h-[440px]">
              <TradingViewWidget
                scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js"
                config={TECHNICAL_ANALYSIS_WIDGET_CONFIG(widgetSymbol)}
                className="h-full w-full"
                hideAttribution
              />
            </PanelBody>
          </Panel>

          <Panel className="widget-frame">
            <PanelHeader title="Company Profile" />
            <PanelBody className="h-[460px]">
              <TradingViewWidget
                scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-symbol-profile.js"
                config={COMPANY_PROFILE_WIDGET_CONFIG(widgetSymbol)}
                className="h-full w-full"
                hideAttribution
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
              />
            </PanelBody>
          </Panel>
        </div>
      </div>
    </div>
  );
}