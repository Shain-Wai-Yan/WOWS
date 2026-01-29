import { NextResponse } from 'next/server';

/**
 * Provides the datafeed configuration to the TradingView charting library.
 * This configuration defines the features supported by the datafeed.
 * @see https://www.tradingview.com/charting-library-docs/latest/connecting_data/UDF/#configuration-data
 */
export async function GET() {
  const config = {
    // An array of supported resolutions (time intervals).
    supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
    // Indicates if the datafeed supports symbol search.
    supports_search: true,
    // Indicates if the datafeed supports group requests for symbols.
    supports_group_request: false,
    // Indicates if the datafeed supports marks on the chart.
    supports_marks: false,
    // A list of supported exchanges for symbol filtering.
    exchanges: [
      { value: 'NASDAQ', name: 'NASDAQ', desc: 'NASDAQ Stock Exchange' },
      { value: 'NYSE', name: 'NYSE', desc: 'New York Stock Exchange' },
      { value: 'BINANCE', name: 'BINANCE', desc: 'Binance Crypto Exchange' }
    ],
    // Indicates if the datafeed provides its own time synchronization.
    supports_time: true
  };

  return NextResponse.json(config);
}
