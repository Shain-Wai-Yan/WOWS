import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbolsParam = searchParams.get('symbol') || searchParams.get('symbols') || '';

  if (!symbolsParam) {
    return NextResponse.json({ s: 'error', errmsg: 'no symbol provided' }, { status: 400 });
  }

  const symbols = symbolsParam.split(',').map(s => {
    let ticker = s.toUpperCase().trim().replace(/BINANCE:|BITSTAMP:|COINBASE:/g, '');
    if (ticker.endsWith('USDT')) ticker = ticker.replace('USDT', '-USD');
    if (ticker === 'BTC') ticker = 'BTC-USD';
    if (ticker === 'ETH') ticker = 'ETH-USD';
    if (ticker === 'SOL') ticker = 'SOL-USD';
    if (ticker === 'BNB') ticker = 'BNB-USD';
    if (ticker === 'XRP') ticker = 'XRP-USD';
    if (ticker === 'ADA') ticker = 'ADA-USD';
    if (ticker === 'DOGE') ticker = 'DOGE-USD';
    if (ticker === 'TRX') ticker = 'TRX-USD';
    if (ticker === 'LINK') ticker = 'LINK-USD';
    return ticker;
  });

  try {
    const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbols.join(','))}`;
    const res = await fetch(url, { 
      headers: { 'User-Agent': 'Mozilla/5.0' },
      next: { revalidate: 10 }
    });

    if (res.ok) {
      const data = await res.json();
      const results = data?.quoteResponse?.result || [];
      
      const formatted = results.map((result: any) => ({
        symbol: result.symbol,
        price: result.regularMarketPrice,
        change: result.regularMarketChange,
        changePercent: result.regularMarketChangePercent,
        high: result.regularMarketDayHigh,
        low: result.regularMarketDayLow,
        volume: result.regularMarketVolume,
        name: result.longName || result.shortName,
        image: `https://cryptologos.cc/logos/${result.symbol.toLowerCase().replace('-usd', '')}-${result.symbol.toLowerCase().replace('-usd', '')}-logo.png`
      }));

      return NextResponse.json(formatted);
    }
    
    return NextResponse.json({ s: 'error', errmsg: 'Symbol not found' }, { status: 404 });
  } catch (error) {
    console.error('[Quote] Error:', error);
    return NextResponse.json({ s: 'error', errmsg: 'Failed to fetch quote' }, { status: 500 });
  }
}
