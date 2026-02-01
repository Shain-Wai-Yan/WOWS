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
      { value: 'BINANCE', name: 'BINANCE', desc: 'Binance Crypto Exchange' },
      { value: 'EURONEXT', name: 'Euronext', desc: 'Euronext' },
      { value: 'TSE', name: 'Tokyo Stock Exchange', desc: 'Tokyo Stock Exchange' },
      { value: 'SSE', name: 'Shanghai Stock Exchange', desc: 'Shanghai Stock Exchange' },
      { value: 'HKEX', name: 'Hong Kong Stock Exchange', desc: 'Hong Kong Stock Exchange' },
      { value: 'LSE', name: 'London Stock Exchange', desc: 'London Stock Exchange' },
      { value: 'ASX', name: 'Australian Securities Exchange', desc: 'Australian Securities Exchange' },
      { value: 'TSX', name: 'Toronto Stock Exchange', desc: 'Toronto Stock Exchange' },
      { value: 'FWB', name: 'Frankfurt Stock Exchange', desc: 'Frankfurt Stock Exchange' },
      { value: 'SWX', name: 'SIX Swiss Exchange', desc: 'SIX Swiss Exchange' },
      { value: 'OSL', name: 'Oslo Stock Exchange', desc: 'Oslo Stock Exchange' },
      { value: 'BME', name: 'Bolsa de Madrid', desc: 'Bolsa de Madrid' },
      { value: 'NSE', name: 'National Stock Exchange of India', desc: 'National Stock Exchange of India' },
      { value: 'BSE', name: 'Bombay Stock Exchange', desc: 'Bombay Stock Exchange' },
      { value: 'KRX', name: 'Korea Exchange', desc: 'Korea Exchange' },
      { value: 'JSE', name: 'Johannesburg Stock Exchange', desc: 'Johannesburg Stock Exchange' },
      { value: 'Bovespa', name: 'B3 (Brasil Bolsa Balcão)', desc: 'B3 (Brasil Bolsa Balcão)' },
      { value: 'BMV', name: 'Bolsa Mexicana de Valores', desc: 'Bolsa Mexicana de Valores' },
      { value: 'TWSE', name: 'Taiwan Stock Exchange', desc: 'Taiwan Stock Exchange' }
    ],
    // Indicates if the datafeed provides its own time synchronization.
    supports_time: true
  };

  return NextResponse.json(config);
}
