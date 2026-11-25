// Loaded for isolated browser tests and their local preview.
process.env.WOWS_SAMPLE_MARKET_DATA = "1";
const nativeFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return nativeFetch(input, init);
  const { pathname, hostname, searchParams } = url;
  const now = Date.now();

  if ((hostname === "financialmodelingprep.com" && /^\/image-stock\/(AAPL|NVDA)\.png$/.test(pathname)) ||
      (hostname === "api.dharun.dev" && /^\/v1\/stock-logos\/(ALAB|SITM|MXL|NYSE%3AASX)$/.test(pathname)) ||
      (hostname === "bin.bnbstatic.com" && pathname === "/static/images/common/coins/BTC.png")) {
    return new Response('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="6" fill="navy"/><path d="M5 8h6" stroke="white"/></svg>', {
      headers: { "Content-Type": "image/svg+xml" },
    });
  }

  if (hostname.endsWith(".finance.yahoo.com") && pathname.endsWith("/search")) {
    return Response.json({ quotes: searchParams.get("q") === "AAPL"
      ? [{ symbol: "AAPL", longname: "Apple Inc.", exchDisp: "NASDAQ", quoteType: "EQUITY" }]
      : [] });
  }
  if (hostname.endsWith(".finance.yahoo.com") && pathname.includes("/finance/chart/")) {
    const symbol = decodeURIComponent(pathname.split("/").at(-1));
    const price = symbol.includes("BTC") ? 60_000 : /^(USDT|USDC)-USD$/.test(symbol) ? 1 : 195;
    const timestamp = Math.floor(now / 1_000) - 7_200;
    return Response.json({ chart: { result: [{
      meta: {
        symbol, regularMarketPrice: price, chartPreviousClose: price - 1,
        currency: "USD", longName: symbol === "AAPL" ? "Apple Inc." : symbol,
        fullExchangeName: "Nasdaq", regularMarketTime: timestamp, exchangeTimezoneName: "America/New_York",
      },
      timestamp: [timestamp - 86_400, timestamp],
      indicators: { quote: [{ open: [price, price], close: [price, price], low: [price - 1, price - 1], high: [price + 1, price + 1], volume: [100, 100] }] },
    }] } });
  }
  if (hostname === "www.okx.com" && pathname.endsWith("/instruments")) {
    return Response.json({ data: [{ instId: "BTC-USD", baseCcy: "BTC", quoteCcy: "USD", state: "live" }] });
  }
  if (hostname === "api.exchange.coinbase.com" && /^\/products\/(USDT|USDC)-USD\/stats$/.test(pathname)) {
    return Response.json({ last: "1", open: "1", volume: "1000", high: "1.01", low: "0.99" });
  }
  if (hostname === "api.kraken.com" && pathname.endsWith("/Depth")) {
    const ts = Math.floor(now / 1_000);
    return Response.json({ error: [], result: { XBTUSD: { bids: [["59999", "10", ts]], asks: [["60001", "10", ts]] } } });
  }
  if (hostname.endsWith(".finance.yahoo.com") && pathname.includes("/screener/")) {
    return Response.json({ finance: { result: [{ quotes: [
      { symbol: "AAPL", longName: "Apple Inc.", regularMarketPrice: 195, regularMarketChange: 1, regularMarketChangePercent: 0.5, fullExchangeName: "Nasdaq" },
    ] }] } });
  }
  return new Response(null, { status: 503 });
};
