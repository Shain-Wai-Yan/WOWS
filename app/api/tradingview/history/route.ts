import { NextResponse } from 'next/server';

// Helper: map TradingView resolution format
function mapResolution(res: string) {
  // Handle formats like '1D', '1W', '1M', '1', '5', '15', etc
  res = res.toUpperCase();
  
  // Strip leading '1' for daily/weekly/monthly (1D → D, 1W → W, 1M → M)
  if (res === '1D' || res === 'D') return { poly: 'day', polyMult: 1, finnhub: 'D', binance: '1d' };
  if (res === '1W' || res === 'W') return { poly: 'day', polyMult: 7, finnhub: 'W', binance: '1w' };
  if (res === '1M' || res === 'M') return { poly: 'month', polyMult: 1, finnhub: 'M', binance: '1M' };
  
  // Minute resolutions: 1, 5, 15, 30, 60
  const n = parseInt(res, 10);
  if (!isNaN(n) && n > 0) {
    return { poly: 'minute', polyMult: n, finnhub: n.toString(), binance: `${n}m` };
  }
  
  return { poly: 'day', polyMult: 1, finnhub: 'D', binance: '1d' };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = (searchParams.get('symbol') || '').toString();
  const from = parseInt(searchParams.get('from') || '0', 10);
  const to = parseInt(searchParams.get('to') || `${Math.floor(Date.now()/1000)}`, 10);
  const resolution = searchParams.get('resolution') || 'D';

  if (!symbol) return NextResponse.json({ s: 'error', errmsg: 'missing symbol' });

  console.log(`[TradingView API] Symbol: ${symbol}, Resolution: ${resolution}, From: ${from}, To: ${to}`);

  const isBinance = symbol.toUpperCase().startsWith('BINANCE:') || /USDT$|BTC$/.test(symbol.toUpperCase()) || symbol.toUpperCase().includes('BINANCE');
  const POLYGON = process.env.POLYGON_API_KEY ?? '';
  const FINNHUB = process.env.FINNHUB_API_KEY ?? '';
  const BINANCE_KEY = process.env.BINANCE_API_KEY ?? '';

  const mapped = mapResolution(resolution);

  // 1️⃣ Try Binance for crypto (supports optional API key and pagination)
  if (isBinance) {
    try {
      let ticker = symbol.includes(':') ? symbol.split(':')[1] : symbol;
      // normalize formats like BTC/USDT, BTC-USDT -> BTCUSDT
      ticker = ticker.replace(/[\/-]/g, '').toUpperCase();

      const headers: Record<string,string> = {};
      if (BINANCE_KEY) headers['X-MBX-APIKEY'] = BINANCE_KEY;

      console.log(`[TradingView API] Waterfall #1: Trying Binance for ${ticker} (interval=${mapped.binance})`);

      // Paginated fetch: Binance returns max 1000 candles per call. Loop until range covered.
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
        // if we received less than limit, we're done
        if (data.length < 1000) break;
        // avoid infinite loops
        if (lastOpen <= fetchStart) break;
        fetchStart = lastOpen + 1;
        // safety cap
        if (raw.length > 20000) break;
      }

      if (raw.length > 0) {
        const t: number[] = [];
        const o: number[] = [];
        const h: number[] = [];
        const l: number[] = [];
        const c: number[] = [];
        const v: number[] = [];
        for (const k of raw) {
          t.push(Math.floor(k[0] / 1000));
          o.push(parseFloat(k[1]));
          h.push(parseFloat(k[2]));
          l.push(parseFloat(k[3]));
          c.push(parseFloat(k[4]));
          v.push(parseFloat(k[5]));
        }
        console.log(`[TradingView API] ✓ Binance success: ${t.length} candles`);
        return NextResponse.json({ s: 'ok', t, o, h, l, c, v });
      }
    } catch (e) {
      console.log(`[TradingView API] ✗ Binance failed: ${e}`);
    }
  }

  // 2️⃣ Try Polygon for stocks
  if (POLYGON && !isBinance) {
    try {
      const ticker = symbol.replace(/[:].*$/, ''); // Remove any exchange prefix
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
      return NextResponse.json({ s: 'ok', t, o, h, l, c, v });
    } catch (e) {
      console.log(`[TradingView API] ✗ Polygon failed: ${e}, falling back...`);
    }
  }

  // 3️⃣ Try Finnhub
  if (FINNHUB) {
    try {
      let finnhubSymbol = symbol;
      if (symbol.includes(':')) {
        finnhubSymbol = symbol.split(':')[1]; // EURONEXT:UBI → UBI
      }
      const url = `https://finnhub.io/api/v1/stock/candle?symbol=${encodeURIComponent(finnhubSymbol)}&resolution=${mapped.finnhub}&from=${from}&to=${to}&token=${FINNHUB}`;
      console.log(`[TradingView API] Waterfall #3: Trying Finnhub for ${finnhubSymbol}`);
      const res = await fetch(url);
      if (!res.ok) throw new Error('finnhub http failed');
      const data = await res.json();
      if (data.s === 'ok' && data.t && data.t.length > 0) {
        console.log(`[TradingView API] ✓ Finnhub success: ${data.t.length} candles`);
        return NextResponse.json(data);
      }
      throw new Error(`finnhub no data: ${data.s}`);
    } catch (e) {
      console.log(`[TradingView API] ✗ Finnhub failed: ${e}, falling back...`);
    }
  }

  // 4️⃣ Try Yahoo Finance v8 chart (server-side, maps to TradingView/UDF)
  try {
    const ticker = symbol.replace(/[:].*$/, '');
    // Map resolution -> Yahoo interval
    let yahooInterval = '1d';
    if (mapped.finnhub === '1') yahooInterval = '1m';
    else if (mapped.finnhub === '5') yahooInterval = '5m';
    else if (mapped.finnhub === '15') yahooInterval = '15m';
    else if (mapped.finnhub === '30') yahooInterval = '30m';
    else if (mapped.finnhub === '60') yahooInterval = '60m';
    else if (mapped.finnhub === 'W') yahooInterval = '1wk';
    else if (mapped.finnhub === 'M') yahooInterval = '1mo';

    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${yahooInterval}&period1=${from}&period2=${to}&includePrePost=false`;
    console.log(`[TradingView API] Waterfall #4: Trying Yahoo v8 chart for ${ticker} (interval=${yahooInterval})`);
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) throw new Error('yahoo http failed');
    const data = await res.json();
    const result = data?.chart?.result?.[0];
    if (result && Array.isArray(result.timestamp) && result.indicators && result.indicators.quote && result.indicators.quote[0]) {
      const timestamps: number[] = result.timestamp; // seconds
      const quote = result.indicators.quote[0];
      const opens = quote.open || [];
      const highs = quote.high || [];
      const lows = quote.low || [];
      const closes = quote.close || [];
      const volumes = quote.volume || [];

      const t: number[] = [];
      const o: number[] = [];
      const h: number[] = [];
      const l: number[] = [];
      const c: number[] = [];
      const v: number[] = [];

      for (let i = 0; i < timestamps.length; i++) {
        const ts = timestamps[i];
        const close = closes[i];
        // skip null/undefined bars
        if (close == null) continue;
        t.push(ts);
        o.push(opens[i] ?? close);
        h.push(highs[i] ?? close);
        l.push(lows[i] ?? close);
        c.push(close);
        v.push(volumes[i] ?? 0);
      }

      if (t.length > 0) {
        console.log(`[TradingView API] ✓ Yahoo v8 success: ${t.length} candles`);
        return NextResponse.json({ s: 'ok', t, o, h, l, c, v });
      }
    }
    throw new Error('yahoo no chart data');
  } catch (e) {
    console.log(`[TradingView API] ✗ Yahoo Finance failed: ${e}`);
  }

  console.log(`[TradingView API] ✗ All providers exhausted, returning no_data`);
  return NextResponse.json({ s: 'no_data' });
}
