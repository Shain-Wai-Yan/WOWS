import { NextResponse } from 'next/server';

// In-memory cache to store the results of successful API calls.
const cache = new Map();

/**
 * Maps TradingView resolutions to the formats required by different data providers.
 * @param res The resolution string from TradingView (e.g., '15', 'D', 'W').
 * @returns An object with mapped resolutions for Binance, Polygon, Finnhub, and Yahoo.
 */
function mapResolution(res: string) {
  const resUpper = res.toUpperCase();
  
  // Daily, Weekly, Monthly
  if (resUpper === '1D' || resUpper === 'D') return { poly: 'day', polyMult: 1, finnhub: 'D', binance: '1d', yahoo: '1d' };
  if (resUpper === '1W' || resUpper === 'W') return { poly: 'week', polyMult: 1, finnhub: 'W', binance: '1w', yahoo: '1wk' };
  if (resUpper === '1M' || resUpper === 'M') return { poly: 'month', polyMult: 1, finnhub: 'M', binance: '1M', yahoo: '1mo' };

  // Numeric resolutions (minutes/hours)
  const n = parseInt(res, 10);
  if (!isNaN(n) && n > 0) {
    if (n >= 60) { // Hours
        const hours = n / 60;
        return { poly: 'hour', polyMult: hours, finnhub: '60', binance: `${hours}h`, yahoo: '60m' };
    }
    // Minutes
    return { poly: 'minute', polyMult: n, finnhub: n.toString(), binance: `${n}m`, yahoo: `${n}m` };
  }
  
  // Default fallback
  return { poly: 'day', polyMult: 1, finnhub: 'D', binance: '1d', yahoo: '1d' };
}


export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = (searchParams.get('symbol') || '').toString();
  const from = parseInt(searchParams.get('from') || '0', 10);
  const to = parseInt(searchParams.get('to') || `${Math.floor(Date.now()/1000)}`, 10);
  const resolution = searchParams.get('resolution') || 'D';

  if (!symbol) return NextResponse.json({ s: 'error', errmsg: 'missing symbol' });

  // Normalize common TradingView index/symbol names to exchange tickers
  // This helps the waterfall providers (Binance/Polygon/Finnhub/Yahoo) find matching data
  let normalizedSymbol = symbol;
  try {
    const up = symbol.toUpperCase();
    // Map INDEX:BTCUSD or BTCUSD -> BINANCE:BTCUSDT (Binance has reliable crypto candles)
    if (up.startsWith('INDEX:')) {
      const idx = up.split(':')[1];
      if (idx === 'BTCUSD') normalizedSymbol = 'BINANCE:BTCUSDT';
      else if (idx === 'ETHUSD') normalizedSymbol = 'BINANCE:ETHUSDT';
    } else if (up === 'BTCUSD') {
      normalizedSymbol = 'BINANCE:BTCUSDT';
    } else if (up === 'ETHUSD') {
      normalizedSymbol = 'BINANCE:ETHUSDT';
    }
  } catch (e) {
    normalizedSymbol = symbol;
  }

  // --- Caching Layer ---
  const cacheKey = `${symbol}:${resolution}:${from}:${to}`;
  if (cache.has(cacheKey)) {
    console.log(`[TradingView API] ✓ Cache HIT for ${cacheKey}`);
    return NextResponse.json(cache.get(cacheKey));
  }
  console.log(`[TradingView API] ✗ Cache MISS for ${cacheKey}`);
  // ---------------------

  console.log(`[TradingView API] Symbol: ${symbol} (normalized: ${normalizedSymbol}), Resolution: ${resolution}, From: ${from}, To: ${to}`);

  const isBinance = normalizedSymbol.toUpperCase().startsWith('BINANCE:') || /USDT$|BTC$/.test(normalizedSymbol.toUpperCase()) || normalizedSymbol.toUpperCase().includes('BINANCE');
  const POLYGON = process.env.POLYGON_API_KEY ?? '';
  const FINNHUB = process.env.FINNHUB_API_KEY ?? '';
  const BINANCE_KEY = process.env.BINANCE_API_KEY ?? '';

  const mapped = mapResolution(resolution);

  // 1️⃣ Try Binance for crypto (supports optional API key and pagination)
  if (isBinance) {
    try {
      let ticker = normalizedSymbol.includes(':') ? normalizedSymbol.split(':')[1] : normalizedSymbol;
      // normalize formats like BTC/USDT, BTC-USDT -> BTCUSDT
      ticker = ticker.replace(/[\/-]/g, '').toUpperCase();

      const headers: Record<string,string> = {};
      if (BINANCE_KEY) headers['X-MBX-APIKEY'] = BINANCE_KEY;

      console.log(`[TradingView API] Waterfall #1: Trying Binance for ${ticker} (interval=${mapped.binance})`);

      const startMs = from * 1000;
      const endMs = to * 1000;
      let fetchStart = startMs;
      const raw: any[] = [];
      while (fetchStart <= endMs) {
        const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(ticker)}&interval=${mapped.binance}&startTime=${fetchStart}&endTime=${endMs}&limit=1000`;
        const res = await fetch(url, { headers });
        if (!res.ok) {
          console.log(`[TradingView API] Binance http error ${res.status}`);
          break;
        }
        const data = await res.json();
        if (!Array.isArray(data) || data.length === 0) break;
        raw.push(...data);
        const lastOpen = data[data.length - 1][0];
        if (data.length < 1000) break;
        if (lastOpen <= fetchStart) break;
        fetchStart = lastOpen + 1;
        if (raw.length > 20000) break;
      }

      if (raw.length > 0) {
        const t: number[] = [], o: number[] = [], h: number[] = [], l: number[] = [], c: number[] = [], v: number[] = [];
        for (const k of raw) {
          t.push(Math.floor(k[0] / 1000));
          o.push(parseFloat(k[1]));
          h.push(parseFloat(k[2]));
          l.push(parseFloat(k[3]));
          c.push(parseFloat(k[4]));
          v.push(parseFloat(k[5]));
        }
        console.log(`[TradingView API] ✓ Binance success: ${t.length} candles`);
        const responseData = { s: 'ok', t, o, h, l, c, v };
        cache.set(cacheKey, responseData); // Cache the successful response
        return NextResponse.json(responseData);
      }
    } catch (e) {
      console.log(`[TradingView API] ✗ Binance failed: ${e}`);
    }
  }

  // 2️⃣ Try Polygon for stocks
  if (POLYGON && !isBinance) {
    try {
      const ticker = normalizedSymbol.includes(':') ? normalizedSymbol.split(':')[1] : normalizedSymbol; // Remove any exchange prefix
      const fromDate = new Date(from * 1000).toISOString().slice(0, 10);
      const toDate = new Date(to * 1000).toISOString().slice(0, 10);
      const url = `https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(ticker)}/range/${mapped.polyMult}/${mapped.poly}/${fromDate}/${toDate}?adjusted=true&sort=asc&limit=50000&apiKey=${POLYGON}`;
      console.log(`[TradingView API] Waterfall #2: Trying Polygon for ${ticker}`);
      const res = await fetch(url);
      if (!res.ok) throw new Error('polygon http failed');
      const data = await res.json();
      if (!data.results || data.results.length === 0) throw new Error('polygon no results');
      const t = data.results.map((r: any) => Math.floor(r.t / 1000));
      const o = data.results.map((r: any) => r.o);
      const h = data.results.map((r: any) => r.h);
      const l = data.results.map((r: any) => r.l);
      const c = data.results.map((r: any) => r.c);
      const v = data.results.map((r: any) => r.v);
      console.log(`[TradingView API] ✓ Polygon success: ${t.length} candles`);
      const responseData = { s: 'ok', t, o, h, l, c, v };
      cache.set(cacheKey, responseData);
      return NextResponse.json(responseData);
    } catch (e) {
      console.log(`[TradingView API] ✗ Polygon failed: ${e}, falling back...`);
    }
  }

  // 3️⃣ Try Finnhub
  if (FINNHUB) {
    try {
      let finnhubSymbol = normalizedSymbol;
      if (normalizedSymbol.includes(':')) {
        finnhubSymbol = normalizedSymbol.split(':')[1]; // EURONEXT:UBI → UBI
      }
      const url = `https://finnhub.io/api/v1/stock/candle?symbol=${encodeURIComponent(finnhubSymbol)}&resolution=${mapped.finnhub}&from=${from}&to=${to}&token=${FINNHUB}`;
      console.log(`[TradingView API] Waterfall #3: Trying Finnhub for ${finnhubSymbol}`);
      const res = await fetch(url);
      if (!res.ok) throw new Error('finnhub http failed');
      const data = await res.json();
      if (data.s === 'ok' && data.t && data.t.length > 0) {
        console.log(`[TradingView API] ✓ Finnhub success: ${data.t.length} candles`);
        cache.set(cacheKey, data);
        return NextResponse.json(data);
      }
      throw new Error(`finnhub no data: ${data.s}`);
    } catch (e) {
      console.log(`[TradingView API] ✗ Finnhub failed: ${e}, falling back...`);
    }
  }

  // 4️⃣ Try Yahoo Finance v8 chart (server-side, maps to TradingView/UDF)
  try {
    let ticker = normalizedSymbol.includes(':') ? normalizedSymbol.split(':')[1] : normalizedSymbol;
    const up = ticker.toUpperCase();
    // Map Binance style pairs to Yahoo format, e.g. BTCUSDT -> BTC-USD
    let yahooTicker = ticker;
    if (up.endsWith('USDT')) yahooTicker = `${ticker.slice(0, -4)}-USD`;
    else if (up.endsWith('USD') && !up.endsWith('USDT')) yahooTicker = `${ticker.slice(0, -3)}-USD`;

    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooTicker)}?interval=${mapped.yahoo}&period1=${from}&period2=${to}&includePrePost=false`;
    console.log(`[TradingView API] Waterfall #4: Trying Yahoo v8 chart for ${yahooTicker} (interval=${mapped.yahoo})`);
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) throw new Error('yahoo http failed');
    const data = await res.json();
    const result = data?.chart?.result?.[0];
    if (result && Array.isArray(result.timestamp) && result.indicators && result.indicators.quote && result.indicators.quote[0]) {
      const timestamps: number[] = result.timestamp; // seconds
      const quote = result.indicators.quote[0];
      const t: number[] = [], o: number[] = [], h: number[] = [], l: number[] = [], c: number[] = [], v: number[] = [];

      for (let i = 0; i < timestamps.length; i++) {
        const close = quote.close[i];
        if (close == null) continue;
        t.push(timestamps[i]);
        o.push(quote.open[i] ?? close);
        h.push(quote.high[i] ?? close);
        l.push(quote.low[i] ?? close);
        c.push(close);
        v.push(quote.volume[i] ?? 0);
      }

      if (t.length > 0) {
        console.log(`[TradingView API] ✓ Yahoo v8 success: ${t.length} candles`);
        const responseData = { s: 'ok', t, o, h, l, c, v };
        cache.set(cacheKey, responseData);
        return NextResponse.json(responseData);
      }
    }
    throw new Error('yahoo no chart data');
  } catch (e) {
    console.log(`[TradingView API] ✗ Yahoo Finance failed: ${e}`);
  }

  console.log(`[TradingView API] ✗ All providers exhausted, returning no_data`);
  return NextResponse.json({ s: 'no_data' });
}
