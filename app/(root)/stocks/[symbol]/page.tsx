import TradingViewWidget from "@/components/TradingViewWidget";
import AdvancedStockChart from "@/components/AdvancedStockChart";
import WatchlistButton from "@/components/WatchlistButton";
import TradeButton from "@/components/trade/TradeButton";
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

export default async function StockDetails({ params }: StockDetailsPageProps) {
  const resolvedParams = await params;
  const rawSymbol = resolvedParams?.symbol;

  if (!rawSymbol || rawSymbol === "undefined") {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <h2 className="text-xl font-semibold">Invalid Stock Symbol</h2>
        <p className="text-gray-500">
          Please try searching for a different ticker.
        </p>
      </div>
    );
  }

  const apiSymbol = rawSymbol.toUpperCase();
  const widgetSymbol = formatForTVWidgets(apiSymbol);

  return (
    <div className="min-h-screen bg-[#0B0E11]">
      <div className="px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8 max-w-[1600px] mx-auto">

        {/* ── Page header: symbol + watchlist button ── */}
        <div className="flex items-center justify-between gap-3 mb-4 sm:mb-6">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-white tracking-tight">
              {apiSymbol}
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5 truncate">
              {widgetSymbol}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <TradeButton symbol={apiSymbol} />
            <WatchlistButton
              symbol={apiSymbol}
              company={apiSymbol}
            />
          </div>
        </div>

        {/* ── Symbol info ticker bar ── */}
        <div className="mb-4 sm:mb-6 rounded-xl overflow-hidden border border-white/5">
          <TradingViewWidget
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-symbol-info.js"
            config={SYMBOL_INFO_WIDGET_CONFIG(widgetSymbol)}
            className="h-full w-full"
            hideAttribution
          />
        </div>

        {/* ── Main grid: charts left, analysis right ── */}
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 sm:gap-6">

          {/* Left: charts — full width on mobile, 3/5 on xl */}
          <div className="xl:col-span-3 flex flex-col gap-4 sm:gap-6">

            {/* Candlestick chart */}
            <div className="rounded-xl overflow-hidden border border-white/5 bg-[#131722] flex flex-col">
              <div className="px-4 py-2.5 border-b border-white/5 bg-[#0F1419] shrink-0">
                <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  Candlestick Chart
                </h2>
              </div>
              {/* Height ladder: 340px mobile → 420px sm → 520px md → 580px lg */}
              <div className="h-[340px] sm:h-[420px] md:h-[520px] lg:h-[580px]">
                <AdvancedStockChart
                  symbol={apiSymbol}
                  style={1}
                  containerId="tv_candle_chart"
                  className="h-full"
                />
              </div>
            </div>

            {/* Baseline / Area chart */}
            <div className="rounded-xl overflow-hidden border border-white/5 bg-[#131722] flex flex-col">
              <div className="px-4 py-2.5 border-b border-white/5 bg-[#0F1419] shrink-0">
                <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  Baseline Chart
                </h2>
              </div>
              <div className="h-[300px] sm:h-[380px] md:h-[460px] lg:h-[520px]">
                <AdvancedStockChart
                  symbol={apiSymbol}
                  style={10}
                  containerId="tv_baseline_chart"
                  className="h-full"
                />
              </div>
            </div>

          </div>

          {/* Right: analysis widgets — full width on mobile, 2/5 on xl */}
          <div className="xl:col-span-2 flex flex-col gap-4 sm:gap-6">

            {/* Technical Analysis */}
            <div className="rounded-xl overflow-hidden border border-white/5 bg-[#131722] flex flex-col">
              <div className="px-4 py-2.5 border-b border-white/5 bg-[#0F1419] shrink-0">
                <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  Technical Analysis
                </h2>
              </div>
              <div className="min-h-[420px]">
                <TradingViewWidget
                  scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js"
                  config={TECHNICAL_ANALYSIS_WIDGET_CONFIG(widgetSymbol)}
                  className="h-full w-full"
                  hideAttribution
                />
              </div>
            </div>

            {/* Company Profile */}
            <div className="rounded-xl overflow-hidden border border-white/5 bg-[#131722] flex flex-col">
              <div className="px-4 py-2.5 border-b border-white/5 bg-[#0F1419] shrink-0">
                <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  Company Profile
                </h2>
              </div>
              <div className="min-h-[460px]">
                <TradingViewWidget
                  scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-symbol-profile.js"
                  config={COMPANY_PROFILE_WIDGET_CONFIG(widgetSymbol)}
                  className="h-full w-full"
                  hideAttribution
                />
              </div>
            </div>

            {/* Financials */}
            <div className="rounded-xl overflow-hidden border border-white/5 bg-[#131722] flex flex-col">
              <div className="px-4 py-2.5 border-b border-white/5 bg-[#0F1419] shrink-0">
                <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  Financials
                </h2>
              </div>
              <div className="min-h-[600px] sm:min-h-[800px]">
                <TradingViewWidget
                  scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-financials.js"
                  config={COMPANY_FINANCIALS_WIDGET_CONFIG(widgetSymbol)}
                  className="h-full w-full"
                  hideAttribution
                />
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}