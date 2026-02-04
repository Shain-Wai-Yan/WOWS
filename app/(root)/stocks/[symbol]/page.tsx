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
  const inWatchlist = await isInWatchlist(apiSymbol);

  return (
    <div className="flex min-h-screen p-4 md:p-6 lg:p-8">
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full">
        {/* Left column */}
        <div className="flex flex-col gap-6">
          <TradingViewWidget
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-symbol-info.js"
            config={SYMBOL_INFO_WIDGET_CONFIG(widgetSymbol)}
            height={170}
          />

          {/* IMPORTANT: AdvancedStockChart uses your UDF feed. 
              We use apiSymbol (6758.T) here so your backend can find the data.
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
            style={10}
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
            config={TECHNICAL_ANALYSIS_WIDGET_CONFIG(widgetSymbol)}
            height={400}
          />

          <TradingViewWidget
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-company-profile.js"
            config={COMPANY_PROFILE_WIDGET_CONFIG(widgetSymbol)}
            height={440}
          />

          <TradingViewWidget
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-financials.js"
            config={COMPANY_FINANCIALS_WIDGET_CONFIG(widgetSymbol)}
            height={800}
          />
        </div>
      </section>
    </div>
  );
}