import TradingViewWidget from "@/components/TradingViewWidget";
import AdvancedStockChart from "@/components/AdvancedStockChart";
import WatchlistButton from "@/components/WatchlistButton";
import { isInWatchlist } from "@/lib/actions/watchlist.actions";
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

  // Handle common exchange suffixes
  if (s.endsWith(".PA")) return `EURONEXT:${s.replace(".PA", "")}`; // Paris
  if (s.endsWith(".L")) return `LSE:${s.replace(".L", "")}`; // London
  if (s.endsWith(".DE")) return `XETR:${s.replace(".DE", "")}`; // Xetra (Germany)
  if (s.endsWith(".AS")) return `EURONEXT:${s.replace(".AS", "")}`; // Amsterdam
  if (s.endsWith(".MC")) return `BME:${s.replace(".MC", "")}`; // Madrid

  // Add more mappings as you expand to other markets
  return s;
};

export default async function StockDetails({ params }: StockDetailsPageProps) {
  // 1. Await params
  const resolvedParams = await params;
  const rawSymbol = resolvedParams?.symbol; // e.g., "UBI.PA"

  // 2. Guard Clause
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

  // 3. Prepare Symbols
  // For your API/Database/Advanced Chart (e.g., "UBI.PA")
  const apiSymbol = rawSymbol.toUpperCase();
  // For TradingView's hosted widgets (e.g., "EURONEXT:UBI")
  const widgetSymbol = formatForTVWidgets(apiSymbol);

  // 4. Check watchlist status using the database-friendly symbol
  const inWatchlist = await isInWatchlist(apiSymbol);

  return (
    <div className="flex min-h-screen p-4 md:p-6 lg:p-8">
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full">
        {/* Left column */}
        <div className="flex flex-col gap-6">
          <TradingViewWidget
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-symbol-info.js"
            config={SYMBOL_INFO_WIDGET_CONFIG(widgetSymbol)} // Needs Prefix
            height={170}
          />

          {/* IMPORTANT: AdvancedStockChart uses your UDF feed. 
              We use apiSymbol (UBI.PA) here so your backend can find the data.
          */}
          {/* First Chart: Candles */}
          <AdvancedStockChart
            symbol={apiSymbol}
            style={1}
            height={550}
            containerId="tv_candle_chart"
          />

          {/* Second Chart: Line/Area */}
          <AdvancedStockChart
            symbol={apiSymbol}
            style={10} // Changed to 3 for Area or 2 for Line
            height={550}
            containerId="tv_baseline_chart"
          />
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <WatchlistButton
              symbol={apiSymbol}
              company={apiSymbol}
              isInWatchlist={inWatchlist}
            />
          </div>

          <TradingViewWidget
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js"
            config={TECHNICAL_ANALYSIS_WIDGET_CONFIG(widgetSymbol)} // Prefix usually works better here
            height={400}
          />

          <TradingViewWidget
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-company-profile.js"
            config={COMPANY_PROFILE_WIDGET_CONFIG(widgetSymbol)} // Needs Prefix
            height={440}
          />

          <TradingViewWidget
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-financials.js"
            config={COMPANY_FINANCIALS_WIDGET_CONFIG(widgetSymbol)} // Needs Prefix
            height={800}
          />
        </div>
      </section>
    </div>
  );
}
