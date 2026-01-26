import TradingViewWidget from "@/components/TradingViewWidget";
import WatchlistButton from "@/components/WatchlistButton";
import { isInWatchlist } from "@/lib/actions/watchlist.actions";
import {
  SYMBOL_INFO_WIDGET_CONFIG,
  CANDLE_CHART_WIDGET_CONFIG,
  BASELINE_WIDGET_CONFIG,
  TECHNICAL_ANALYSIS_WIDGET_CONFIG,
  COMPANY_PROFILE_WIDGET_CONFIG,
  COMPANY_FINANCIALS_WIDGET_CONFIG,
} from "@/lib/constants";

interface StockDetailsPageProps {
  params: Promise<{
    symbol: string;
  }>;
}

// Helper to convert Finnhub symbols to TradingView symbols
const formatTradingViewSymbol = (symbol: string) => {
  const s = symbol.toUpperCase();
  // TradingView needs "EXCHANGE:SYMBOL" for non-US stocks
  if (s.endsWith('.PA')) return `EURONEXT:${s.replace('.PA', '')}`;
  if (s.endsWith('.L')) return `LSE:${s.replace('.L', '')}`;
  return s;
};

export default async function StockDetails({ params }: StockDetailsPageProps) {
  // 1. Await params (Required for Next.js 15)
  const resolvedParams = await params;
  const symbol = resolvedParams?.symbol;

  // 2. Guard Clause
  if (!symbol || symbol === "undefined") {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <h2 className="text-xl font-semibold">Invalid Stock Symbol</h2>
        <p className="text-gray-500">Please try searching for a different ticker.</p>
      </div>
    );
  }

  // 3. Prepare formatted symbols
  const tvSymbol = formatTradingViewSymbol(symbol);
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;
  
  // 4. Check watchlist status (using the original symbol from the URL)
  const inWatchlist = await isInWatchlist(symbol);

  return (
    <div className="flex min-h-screen p-4 md:p-6 lg:p-8">
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full">
        {/* Left column */}
        <div className="flex flex-col gap-6">
          <TradingViewWidget
            scriptUrl={`${scriptUrl}symbol-info.js`}
            config={SYMBOL_INFO_WIDGET_CONFIG(tvSymbol)} // USE tvSymbol
            height={170}
          />

          <TradingViewWidget
            scriptUrl={`${scriptUrl}advanced-chart.js`}
            config={CANDLE_CHART_WIDGET_CONFIG(tvSymbol)} // USE tvSymbol
            className="custom-chart"
            height={600}
          />

          <TradingViewWidget
            scriptUrl={`${scriptUrl}advanced-chart.js`}
            config={BASELINE_WIDGET_CONFIG(tvSymbol)} // USE tvSymbol
            className="custom-chart"
            height={600}
          />
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between">
            {/* Database actions should keep the original symbol (e.g., UBI.PA) */}
            <WatchlistButton 
              symbol={symbol.toUpperCase()} 
              company={symbol.toUpperCase()} 
              isInWatchlist={inWatchlist} 
            />
          </div>

          <TradingViewWidget
  scriptUrl={`${scriptUrl}technical-analysis.js`}
  // Try using the plain symbol first if tvSymbol is causing a blank box
  config={TECHNICAL_ANALYSIS_WIDGET_CONFIG(symbol)} 
  height={400}
/>

          <TradingViewWidget
            scriptUrl={`${scriptUrl}company-profile.js`}
            config={COMPANY_PROFILE_WIDGET_CONFIG(tvSymbol)} // USE tvSymbol
            height={440}
          />

          <TradingViewWidget
            scriptUrl={`${scriptUrl}financials.js`}
            config={COMPANY_FINANCIALS_WIDGET_CONFIG(tvSymbol)} // USE tvSymbol
            height={464}
          />
        </div>
      </section>
    </div>
  );
}