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
    
    // Map suffixes to exchange names
    if (s.endsWith('.PA')) return 'EURONEXT';
    if (s.endsWith('.AS')) return 'EURONEXT';
    if (s.endsWith('.BR')) return 'EURONEXT';
    if (s.endsWith('.LS')) return 'EURONEXT';
    if (s.endsWith('.L')) return 'LSE';
    if (s.endsWith('.DE')) return 'XETRA';
    if (s.endsWith('.F')) return 'FWB';
    if (s.endsWith('.T')) return 'TSE';
    if (s.endsWith('.HK')) return 'HKEX';
    if (s.endsWith('.TO')) return 'TSX';
    if (s.endsWith('.V')) return 'TSXV';
    if (s.endsWith('.SA')) return 'BOVESPA';
    if (s.endsWith('.MX')) return 'BMV';
    if (s.endsWith('.SI')) return 'SGX';
    if (s.endsWith('.SS')) return 'SSE';
    if (s.endsWith('.KS')) return 'KRX';
    if (s.endsWith('.TW')) return 'TWSE';
    if (s.endsWith('.BO')) return 'BSE';
    if (s.endsWith('.NS')) return 'NSE';
    if (s.endsWith('.VI')) return 'VIE';
    if (s.endsWith('.ST')) return 'STO';
    if (s.endsWith('.OL')) return 'OSL';
    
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
          ticker: decodedSymbol, // Keep the full decoded symbol for consistency
          description: symbolInfo.description || decodedSymbol,
          exchange: exchange, // ← THIS IS THE FIX!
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
    
    // Use the ticker from symbolInfo which contains the full formatted symbol
    let apiSymbol = symbolInfo.ticker || symbolInfo.name;
    
    // CRITICAL: Decode URL-encoded symbols (e.g., "DUS%3A096" -> "DUS:096")
    // TradingView may pass URL-encoded symbols, but our API expects decoded format
    apiSymbol = decodeURIComponent(apiSymbol);
    
    console.log('[UDF] getBars called:', {
      symbol: apiSymbol, 
      resolution,
      from,
      to,
      firstDataRequest,
    });

    // Use encodeURIComponent to properly encode for URL params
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
              time: data.t[i] * 1000, // Convert to milliseconds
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
    // Real-time updates not implemented
  };

  unsubscribeBars = (subscriberUID: string) => {
    console.log('[UDF] unsubscribeBars called');
    // Not implemented
  };
}