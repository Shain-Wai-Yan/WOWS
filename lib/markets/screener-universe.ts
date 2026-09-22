/**
 * Liquid, recognizable instruments shown before a signed-in user's holdings
 * and watchlist are merged in. Keep this explicit: SYMBOL_DIRECTORY is ordered
 * by sector, so slicing its first rows silently produced an almost all-tech
 * screener rather than a useful market sample.
 */
export const SCREENER_CURATED_SYMBOLS = [
  'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA',
  'JPM', 'BAC', 'V', 'MA',
  'LLY', 'UNH', 'JNJ',
  'XOM', 'CVX',
  'WMT', 'COST', 'HD', 'PG', 'KO', 'PEP',
  'DIS', 'NFLX', 'BA', 'CAT', 'GE', 'NEE',
  'SPY', 'QQQ', 'IWM', 'GLD', 'USO', 'AIQ',
  'BTCUSDT', 'ETHUSDT',
  'CL=F', 'GC=F', 'SI=F', 'NG=F',
] as const;

