/* eslint-disable @typescript-eslint/no-explicit-any -- interfaces with untyped TradingView datafeed + external API JSON */
export class UDFDatafeed {
  private baseUrl: string;
  private symbolCache: Map<string, any> = new Map();
  private historyCache: Map<string, any[]> = new Map();
  private subscriptions: Map<string, {
    symbolInfo: any;
    resolution: string;
    lastBar: any;
    listener: (bar: any) => void;
    interval: NodeJS.Timeout;
  }> = new Map();

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  private normalizeSymbol(symbolName: string): string {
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
      if (s.endsWith(suffix)) return suffixMap[suffix];
    }
    
    if (s.includes('USDT') || s.includes('BTC') || s.includes('ETH')) return 'BINANCE';
    return 'NASDAQ';
  }

  onReady = (callback: (config: any) => void) => {
    fetch(`${this.baseUrl}/config`)
      .then((res) => res.json())
      .then((config) => callback(config))
      .catch(() => callback({
        supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
        supports_search: true,
        supports_group_request: false,
        supports_marks: false,
        supports_time: true,
      }));
  };

  searchSymbols = (userInput: string, exchange: string, symbolType: string, onResultReadyCallback: (results: any[]) => void) => {
    if (!userInput) return onResultReadyCallback([]);
    fetch(`${this.baseUrl}/search?query=${encodeURIComponent(userInput)}&limit=30`)
      .then((res) => res.json())
      .then((results) => onResultReadyCallback(results))
      .catch(() => onResultReadyCallback([]));
  };

  resolveSymbol = (symbolName: string, onSymbolResolvedCallback: (symbolInfo: any) => void, onResolveErrorCallback: (reason: string) => void) => {
    const decodedSymbol = decodeURIComponent(symbolName);
    
    if (this.symbolCache.has(decodedSymbol)) {
      return onSymbolResolvedCallback(this.symbolCache.get(decodedSymbol));
    }

    fetch(`${this.baseUrl}/symbols?symbol=${encodeURIComponent(decodedSymbol)}`)
      .then((res) => res.json())
      .then((symbolInfo) => {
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
          has_intraday: true,
          has_daily: true,
          has_weekly_and_monthly: true,
          supported_resolutions: symbolInfo.supported_resolutions || ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
          currency_code: symbolInfo.currency_code,
          logo: symbolInfo.logo,
        };
        this.symbolCache.set(decodedSymbol, info);
        onSymbolResolvedCallback(info);
      })
      .catch(() => onResolveErrorCallback('Symbol not found'));
  };

  getBars = (symbolInfo: any, resolution: string, periodParams: any, onHistoryCallback: (bars: any[], meta: any) => void, onErrorCallback: (reason: string) => void) => {
    const { from, to, firstDataRequest } = periodParams;
    const apiSymbol = symbolInfo.ticker || symbolInfo.name;
    const cacheKey = `${apiSymbol}-${resolution}-${from}-${to}`;

    if (this.historyCache.has(cacheKey) && !firstDataRequest) {
      const cachedBars = this.historyCache.get(cacheKey)!;
      return onHistoryCallback(cachedBars, { noData: cachedBars.length === 0 });
    }

    const url = `${this.baseUrl}/history?symbol=${encodeURIComponent(apiSymbol)}&resolution=${encodeURIComponent(resolution)}&from=${from}&to=${to}`;
    
    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        if (data.s === 'ok' && data.t) {
          const bars = data.t.map((t: number, i: number) => ({
            time: t * 1000,
            open: data.o[i],
            high: data.h[i],
            low: data.l[i],
            close: data.c[i],
            volume: data.v[i],
          }));
          this.historyCache.set(cacheKey, bars);
          onHistoryCallback(bars, { noData: bars.length === 0 });
        } else {
          onHistoryCallback([], { noData: true });
        }
      })
      .catch((e) => onErrorCallback(e.message));
  };

  // How far back to look so the response reliably contains the latest bar for
  // the given resolution. A fixed 1-hour window (the old behaviour) returns
  // nothing for daily/weekly/monthly charts.
  private lookbackSeconds(resolution: string): number {
    const upper = resolution.toUpperCase();
    if (upper === 'M' || upper === '1M') return 95 * 24 * 3600;   // ~3 months
    if (upper === 'W' || upper === '1W') return 35 * 24 * 3600;   // ~5 weeks
    if (upper === 'D' || upper === '1D') return 5 * 24 * 3600;    // ~5 days
    const n = parseInt(resolution, 10);
    if (!isNaN(n) && n >= 60) return 2 * 24 * 3600;               // hourly → 2 days
    return 6 * 3600;                                              // intraday → 6 hours
  }

  subscribeBars = (symbolInfo: any, resolution: string, onRealtimeCallback: (bar: any) => void, subscriberUID: string) => {
    if (this.subscriptions.has(subscriberUID)) return;

    const apiSymbol = symbolInfo.ticker || symbolInfo.name;
    const lookback = this.lookbackSeconds(resolution);

    const poll = () => {
      // Don't burn free-API quota while the tab is in the background.
      if (typeof document !== 'undefined' && document.hidden) return;

      const to = Math.floor(Date.now() / 1000);
      const from = to - lookback;
      const url = `${this.baseUrl}/history?symbol=${encodeURIComponent(apiSymbol)}&resolution=${encodeURIComponent(resolution)}&from=${from}&to=${to}`;

      fetch(url)
        .then(res => res.json())
        .then(data => {
          if (data.s === 'ok' && data.t && data.t.length > 0) {
            const lastIdx = data.t.length - 1;
            onRealtimeCallback({
              time: data.t[lastIdx] * 1000,
              open: data.o[lastIdx],
              high: data.h[lastIdx],
              low: data.l[lastIdx],
              close: data.c[lastIdx],
              volume: data.v[lastIdx],
            });
          }
        }).catch(() => {});
    };

    // Poll every 60s (was 15s) — gentler on free APIs, still timely.
    const interval = setInterval(poll, 60000);

    this.subscriptions.set(subscriberUID, {
      symbolInfo,
      resolution,
      lastBar: null,
      listener: onRealtimeCallback,
      interval
    });
  };

  unsubscribeBars = (subscriberUID: string) => {
    const sub = this.subscriptions.get(subscriberUID);
    if (sub) {
      clearInterval(sub.interval);
      this.subscriptions.delete(subscriberUID);
    }
  };
}