// UDF-compatible datafeed implementation for TradingView charting library
export class UDFDatafeed {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, ''); // Remove trailing slash
  }

  /**
   * Normalizes symbol format for API calls
   * Handles formats like:
   * - "EURONEXT:UBI" -> returns "EURONEXT:UBI" for symbols endpoint
   * - "AAPL" -> returns "AAPL"
   * - "NYSE:AAPL" -> returns "NYSE:AAPL"
   */
  private normalizeSymbol(symbolName: string): string {
    // If already in EXCHANGE:SYMBOL format, return as is
    if (symbolName.includes(':')) {
      return symbolName;
    }
    // Otherwise return raw symbol
    return symbolName;
  }

  /**
   * Extract exchange from symbol suffix (e.g., "PHIA.PA" -> "EURONEXT")
   * This is needed because TradingView requires the exchange field
   */
  private extractExchangeFromSymbol(symbol: string): string {
    const s = symbol.toUpperCase();
    
    // Complete mapping of all supported exchanges
    const suffixMap: Record<string, string> = {
      '.PA': 'EURONEXT', '.AS': 'EURONEXT', '.BR': 'EURONEXT', 
      '.LS': 'EURONEXT', '.MI': 'EURONEXT', '.OL': 'EURONEXT',
      '.DE': 'XETRA', '.F': 'FWB', '.L': 'LSE', '.VI': 'VIE',
      '.HK': 'HKEX', '.T': 'TSE', '.TO': 'TSX', '.V': 'TSXV',
      '.SA': 'BOVESPA', '.MX': 'BMV', '.SI': 'SGX', '.SS': 'SSE',
      '.SZ': 'SZSE', '.JK': 'IDX', '.KS': 'KRX', '.TW': 'TWSE',
      '.TA': 'TASE', '.ST': 'STO', '.NS': 'NSE', '.BO': 'BSE',
      '.EL': 'ATHEN', '.KL': 'BURSA', '.BK': 'SET',
      '.SW': 'SIX', '.AT': 'VIE', '.MT': 'MALTA', '.BA': 'BYMA',
      '.CR': 'BVCR', '.IS': 'ISE', '.CO': 'CPH', '.HE': 'HEL',
      '.IR': 'ISE', '.IC': 'ICE', '.PR': 'BVCV', '.UR': 'MVB',
      '.AX': 'ASX',
    };
    
    // Sort by length (longest first) to avoid conflicts like .OL vs .L
    const suffixes = Object.keys(suffixMap).sort((a, b) => b.length - a.length);
    
    for (const suffix of suffixes) {
      if (s.endsWith(suffix)) {
        return suffixMap[suffix];
      }
    }
    
    // US stocks (no suffix) default to NASDAQ
    return 'NASDAQ';
  }

  onReady = (callback: (config: any) => void) => {
    console.log('[UDF] onReady called');
    fetch(`${this.baseUrl}/config`)
      .then((res) => res.json())
      .then((config) => {
        console.log('[UDF] Config loaded:', config);
        callback(config);
      })
      .catch((e) => {
        console.error('[UDF] Error fetching config:', e);
        callback({
          supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
          supports_search: true,
          supports_group_request: false,
          supports_marks: false,
          supports_time: true,
        });
      });
  };

  searchSymbols = (
    userInput: string,
    exchange: string,
    symbolType: string,
    onResultReadyCallback: (results: any[]) => void
  ) => {
    console.log('[UDF] searchSymbols called with:', userInput, 'exchange:', exchange);
    if (!userInput) {
      onResultReadyCallback([]);
      return;
    }

    fetch(`${this.baseUrl}/search?query=${encodeURIComponent(userInput)}&limit=30`)
      .then((res) => res.json())
      .then((results) => {
        console.log('[UDF] Search results received:', results);
        onResultReadyCallback(results);
      })
      .catch((e) => {
        console.error('[UDF] Error searching symbols:', e);
        onResultReadyCallback([]);
      });
  };

  resolveSymbol = (
    symbolName: string,
    onSymbolResolvedCallback: (symbolInfo: any) => void,
    onResolveErrorCallback: (reason: string) => void
  ) => {
    console.log('[UDF] resolveSymbol called for:', symbolName);
    
    // CRITICAL: Decode URL-encoded symbols (e.g., "DUS%3A096" -> "DUS:096")
    let decodedSymbol = decodeURIComponent(symbolName);
    console.log('[UDF] Decoded symbol:', decodedSymbol);
    
    const normalizedSymbol = this.normalizeSymbol(decodedSymbol);
    console.log('[UDF] Normalized symbol for API call:', normalizedSymbol);
    
    fetch(`${this.baseUrl}/symbols?symbol=${encodeURIComponent(normalizedSymbol)}`)
      .then((res) => res.json())
      .then((symbolInfo) => {
        console.log('[UDF] Symbol info resolved:', symbolInfo);

        // CRITICAL FIX: Extract exchange from symbol if not provided by backend
        const exchange = symbolInfo.exchange || this.extractExchangeFromSymbol(decodedSymbol);

        const info = {
          name: symbolInfo.name || decodedSymbol,
          ticker: decodedSymbol,
          description: symbolInfo.description || decodedSymbol,
          exchange: exchange, // ← THE FIX!
          type: symbolInfo.type || 'stock',
          session: symbolInfo.session || '24x7',
          timezone: symbolInfo.timezone || 'Etc/UTC',
          minmov: symbolInfo.minmov || 1,
          pricescale: symbolInfo.pricescale || 100,
          has_intraday: symbolInfo.has_intraday !== false,
          has_daily: symbolInfo.has_daily !== false,
          has_weekly_and_monthly: symbolInfo.has_weekly_and_monthly !== false,
          supported_resolutions: symbolInfo.supported_resolutions || ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
          currency_code: symbolInfo.currency_code,
          logo: symbolInfo.logo,
        };
        
        console.log('[UDF] Returning symbol info with exchange:', info.exchange);
        onSymbolResolvedCallback(info);
      })
      .catch((e) => {
        console.error('[UDF] Error resolving symbol:', e);
        onResolveErrorCallback('Symbol not found');
      });
  };

  getBars = (
    symbolInfo: any,
    resolution: string,
    periodParams: any,
    onHistoryCallback: (bars: any[], meta: any) => void,
    onErrorCallback: (reason: string) => void
  ) => {
    const { from, to, firstDataRequest } = periodParams;
    
    let apiSymbol = symbolInfo.ticker || symbolInfo.name;
    apiSymbol = decodeURIComponent(apiSymbol);
    
    console.log('[UDF] getBars called:', {
      symbol: apiSymbol, 
      resolution,
      from,
      to,
      firstDataRequest,
    });

    const url = `${this.baseUrl}/history?symbol=${encodeURIComponent(apiSymbol)}&resolution=${encodeURIComponent(resolution)}&from=${from}&to=${to}`;
    console.log('[UDF] Fetching bars from:', url);

    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        console.log('[UDF] History data received:', data);
        if (data.s === 'ok' && data.t && data.o && data.c) {
          const bars = [];
          for (let i = 0; i < data.t.length; i++) {
            bars.push({
              time: data.t[i] * 1000,
              open: data.o[i],
              high: data.h[i],
              low: data.l[i],
              close: data.c[i],
              volume: data.v[i],
            });
          }
          console.log('[UDF] Bars formatted:', bars.length, 'bars');
          onHistoryCallback(bars, { noData: bars.length === 0 });
        } else if (data.s === 'no_data' || !data.t) {
          console.log('[UDF] No data available');
          onHistoryCallback([], { noData: true });
        } else {
          console.error('[UDF] Error response:', data);
          onErrorCallback('Error fetching history');
        }
      })
      .catch((e) => {
        console.error('[UDF] Error fetching history:', e);
        onErrorCallback(e.message);
      });
  };

  subscribeBars = (
    symbolInfo: any,
    resolution: string,
    onRealtimeCallback: (bar: any) => void,
    subscriberUID: string,
    onResetCacheNeededCallback: () => void
  ) => {
    console.log('[UDF] subscribeBars called for:', symbolInfo.name);
  };

  unsubscribeBars = (subscriberUID: string) => {
    console.log('[UDF] unsubscribeBars called');
  };
}