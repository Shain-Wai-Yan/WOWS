// UDF-compatible datafeed implementation for TradingView charting library
export class UDFDatafeed {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, ''); // Remove trailing slash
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
    console.log('[UDF] searchSymbols called with:', userInput);
    if (!userInput) {
      onResultReadyCallback([]);
      return;
    }

    fetch(`${this.baseUrl}/search?query=${encodeURIComponent(userInput)}&limit=30`)
      .then((res) => res.json())
      .then((results) => {
        console.log('[UDF] Search results:', results);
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
    
    // Extract raw symbol from TradingView format (e.g., EURONEXT:UBI -> UBI)
    let apiSymbol = symbolName;
    if (symbolName.includes(':')) {
      apiSymbol = symbolName.split(':')[1];
    }
    
    fetch(`${this.baseUrl}/symbols?symbol=${encodeURIComponent(apiSymbol)}`)
      .then((res) => res.json())
      .then((symbolInfo) => {
        console.log('[UDF] Symbol info resolved:', symbolInfo);
        const info = {
          name: symbolInfo.name || symbolName,
          ticker: symbolInfo.ticker || apiSymbol,
          description: symbolInfo.description || symbolName,
          exchange: symbolInfo.exchange, // CORRECTED: Pass the exchange field
          type: symbolInfo.type || 'stock',
          session: symbolInfo.session || '24x7',
          timezone: symbolInfo.timezone || 'Etc/UTC',
          minmov: symbolInfo.minmov || 1,
          pricescale: symbolInfo.pricescale || 100,
          has_intraday: symbolInfo.has_intraday !== false,
          supported_resolutions: symbolInfo.supported_resolutions || ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
        };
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
    console.log('[UDF] getBars called:', {
      symbol: symbolInfo.ticker, 
      resolution,
      from,
      to,
      firstDataRequest,
    });

    const url = `${this.baseUrl}/history?symbol=${encodeURIComponent(symbolInfo.ticker)}&resolution=${encodeURIComponent(resolution)}&from=${from}&to=${to}`;

    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        console.log('[UDF] History data received:', data);
        if (data.s === 'ok') {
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
        } else if (data.s === 'no_data') {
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
