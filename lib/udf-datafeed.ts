export class UDFDatafeed {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  private normalizeSymbol(symbolName: string): string {
    if (symbolName.includes(':')) {
      return symbolName;
    }
    return symbolName;
  }

  private extractExchangeFromSymbol(symbol: string): string {
    const s = symbol.toUpperCase();
    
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
    
    const suffixes = Object.keys(suffixMap).sort((a, b) => b.length - a.length);
    
    for (const suffix of suffixes) {
      if (s.endsWith(suffix)) {
        return suffixMap[suffix];
      }
    }
    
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
        console.error('[UDF] Config error:', e);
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
    console.log('[UDF] searchSymbols:', userInput, 'exchange:', exchange);
    
    if (!userInput) {
      onResultReadyCallback([]);
      return;
    }

    fetch(`${this.baseUrl}/search?query=${encodeURIComponent(userInput)}&limit=30`)
      .then((res) => res.json())
      .then((results) => {
        console.log('[UDF] Search results:', results.length);
        onResultReadyCallback(results);
      })
      .catch((e) => {
        console.error('[UDF] Search error:', e);
        onResultReadyCallback([]);
      });
  };

  resolveSymbol = (
    symbolName: string,
    onSymbolResolvedCallback: (symbolInfo: any) => void,
    onResolveErrorCallback: (reason: string) => void
  ) => {
    console.log('[UDF] resolveSymbol:', symbolName);
    
    let decodedSymbol = decodeURIComponent(symbolName);
    console.log('[UDF] Decoded:', decodedSymbol);
    
    const normalizedSymbol = this.normalizeSymbol(decodedSymbol);
    console.log('[UDF] Normalized:', normalizedSymbol);
    
    fetch(`${this.baseUrl}/symbols?symbol=${encodeURIComponent(normalizedSymbol)}`)
      .then((res) => res.json())
      .then((symbolInfo) => {
        console.log('[UDF] Symbol info:', symbolInfo);

        const exchange = symbolInfo.exchange || this.extractExchangeFromSymbol(decodedSymbol);

        const info = {
          name: symbolInfo.name || decodedSymbol,
          ticker: decodedSymbol,
          description: symbolInfo.description || decodedSymbol,
          exchange: exchange,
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
        
        console.log('[UDF] Resolved with exchange:', info.exchange);
        onSymbolResolvedCallback(info);
      })
      .catch((e) => {
        console.error('[UDF] Resolve error:', e);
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
    
    console.log('[UDF] getBars:', {
      symbol: apiSymbol, 
      resolution,
      from,
      to,
      firstDataRequest,
    });

    const url = `${this.baseUrl}/history?symbol=${encodeURIComponent(apiSymbol)}&resolution=${encodeURIComponent(resolution)}&from=${from}&to=${to}`;
    console.log('[UDF] Fetching:', url);

    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        console.log('[UDF] History data:', data.s, data.t?.length || 0, 'bars');
        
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
          console.log('[UDF] Formatted:', bars.length, 'bars');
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
        console.error('[UDF] Fetch error:', e);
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
    console.log('[UDF] subscribeBars:', symbolInfo.name);
  };

  unsubscribeBars = (subscriberUID: string) => {
    console.log('[UDF] unsubscribeBars');
  };
}