import { describe, it, expect, afterEach, vi } from 'vitest';

import { fetchBinanceTickers } from '../lib/market-engine/crypto-pulse/venues/binance';
import { fetchOkxTickers } from '../lib/market-engine/crypto-pulse/venues/okx';
import { fetchBitgetTickers, setBitgetCryptoSymbolsForTesting } from '../lib/market-engine/crypto-pulse/venues/bitget';
import { fetchBybitTickers, setBybitCryptoSymbolsForTesting } from '../lib/market-engine/crypto-pulse/venues/bybit';
import { fetchKrakenTickers } from '../lib/market-engine/crypto-pulse/venues/kraken';
import { fetchCryptoQuote } from '../lib/actions/finnhub.actions';

describe('Cross-Exchange Halted & Dead Market Filtering', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setBitgetCryptoSymbolsForTesting(null);
    setBybitCryptoSymbolsForTesting(null);
    vi.restoreAllMocks();
  });

  it('Binance rejects markets with 0 bid and 0 ask or stale closeTime', async () => {
    globalThis.fetch = async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('ticker/24hr')) {
        return new Response(JSON.stringify([
          {
            symbol: 'BTCUSDT',
            lastPrice: '85000',
            priceChangePercent: '2.5',
            quoteVolume: '10000000',
            volume: '120',
            highPrice: '86000',
            lowPrice: '84000',
            bidPrice: '84999',
            askPrice: '85001',
            closeTime: Date.now(),
          },
          {
            symbol: 'LITUSDT',
            lastPrice: '0.742802',
            priceChangePercent: '0',
            quoteVolume: '0',
            volume: '0',
            highPrice: '0.742802',
            lowPrice: '0.742802',
            bidPrice: '0.00000000',
            askPrice: '0.00000000',
            closeTime: Date.now() - 86400000 * 30, // 30 days stale
          },
        ]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return originalFetch(url);
    };

    const tickers = await fetchBinanceTickers();
    const btc = tickers.find((t) => t.base === 'BTC');
    const lit = tickers.find((t) => t.base === 'LIT');
    expect(btc).toBeDefined();
    expect(lit).toBeUndefined();
  });

  it('OKX rejects markets with empty/0 bids and asks or stale timestamp', async () => {
    globalThis.fetch = async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('market/tickers')) {
        return new Response(JSON.stringify({
          code: '0',
          data: [
            {
              instId: 'BTC-USDT',
              last: '85000',
              open24h: '83000',
              volCcy24h: '5000000',
              vol24h: '60',
              high24h: '86000',
              low24h: '82000',
              bidPx: '84990',
              askPx: '85010',
              ts: Date.now().toString(),
            },
            {
              instId: 'AUDF-USDT',
              last: '0.7144',
              open24h: '0.7144',
              volCcy24h: '0',
              vol24h: '0',
              high24h: '0.7144',
              low24h: '0.7144',
              bidPx: '',
              askPx: '',
              ts: Date.now().toString(),
            },
            {
              instId: 'DEAD-USDT',
              last: '1.20',
              open24h: '1.20',
              volCcy24h: '100',
              vol24h: '80',
              high24h: '1.25',
              low24h: '1.15',
              bidPx: '1.19',
              askPx: '1.21',
              ts: (Date.now() - 86400000 * 5).toString(), // 5 days old
            },
          ],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return originalFetch(url);
    };

    const tickers = await fetchOkxTickers();
    const btc = tickers.find((t) => t.base === 'BTC');
    const audf = tickers.find((t) => t.base === 'AUDF');
    const dead = tickers.find((t) => t.base === 'DEAD');
    expect(btc).toBeDefined();
    expect(audf).toBeUndefined();
    expect(dead).toBeUndefined();
  });

  it('Bitget rejects markets with 0 bid and 0 ask or stale timestamp', async () => {
    setBitgetCryptoSymbolsForTesting(new Set(['BTCUSDT', 'ETHRLUSD', 'STALECOINUSDT']));

    globalThis.fetch = async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('spot/market/tickers')) {
        return new Response(JSON.stringify({
          code: '00000',
          data: [
            {
              symbol: 'BTCUSDT',
              lastPr: '85000',
              change24h: '0.02',
              high24h: '86000',
              low24h: '84000',
              usdtVolume: '15000000',
              baseVolume: '180',
              bidPr: '84995',
              askPr: '85005',
              ts: Date.now().toString(),
            },
            {
              symbol: 'ETHRLUSD',
              lastPr: '2687.38',
              change24h: '0',
              high24h: '2687.38',
              low24h: '2687.38',
              usdtVolume: '0',
              baseVolume: '0',
              bidPr: '0',
              askPr: '0',
              ts: Date.now().toString(),
            },
            {
              symbol: 'STALECOINUSDT',
              lastPr: '10.5',
              change24h: '0.01',
              high24h: '11',
              low24h: '10',
              usdtVolume: '5000',
              baseVolume: '500',
              bidPr: '10.4',
              askPr: '10.6',
              ts: (Date.now() - 86400000 * 4).toString(), // 4 days old
            },
          ],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return originalFetch(url);
    };

    const tickers = await fetchBitgetTickers();
    const btc = tickers.find((t) => t.base === 'BTC');
    const ethrl = tickers.find((t) => t.symbol === 'ETHRLUSD');
    const stale = tickers.find((t) => t.base === 'STALECOIN');
    expect(btc).toBeDefined();
    expect(ethrl).toBeUndefined();
    expect(stale).toBeUndefined();
  });

  it('Bybit rejects markets with 0 bid and 0 ask', async () => {
    setBybitCryptoSymbolsForTesting(new Set(['BTCUSDT', 'HALTEDUSDT']));

    globalThis.fetch = async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('category=spot')) {
        return new Response(JSON.stringify({
          retCode: 0,
          result: {
            category: 'spot',
            list: [
              {
                symbol: 'BTCUSDT',
                lastPrice: '85000',
                price24hPcnt: '0.02',
                highPrice24h: '86000',
                lowPrice24h: '84000',
                turnover24h: '10000000',
                volume24h: '120',
                bid1Price: '84990',
                ask1Price: '85010',
              },
              {
                symbol: 'HALTEDUSDT',
                lastPrice: '5.20',
                price24hPcnt: '0',
                highPrice24h: '5.20',
                lowPrice24h: '5.20',
                turnover24h: '0',
                volume24h: '0',
                bid1Price: '0',
                ask1Price: '0',
              },
            ],
          },
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return originalFetch(url);
    };

    const tickers = await fetchBybitTickers();
    const btc = tickers.find((t) => t.base === 'BTC');
    const halted = tickers.find((t) => t.base === 'HALTED');
    expect(btc).toBeDefined();
    expect(halted).toBeUndefined();
  });

  it('Kraken rejects markets with 0 bid and 0 ask', async () => {
    globalThis.fetch = async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('public/Ticker')) {
        return new Response(JSON.stringify({
          error: [],
          result: {
            XXBTZUSD: {
              c: ['85000', '1.0'],
              o: '83000',
              h: ['86000', '86000'],
              l: ['82000', '82000'],
              v: ['100', '250'],
              p: ['84500', '84500'],
              a: ['85010', '1', '1'],
              b: ['84990', '1', '1'],
            },
            ACXEUR: {
              c: ['0.00000000', '0'],
              o: '0.00000000',
              h: ['0', '0'],
              l: ['0', '0'],
              v: ['0', '0'],
              p: ['0', '0'],
              a: ['0.00000000', '0', '0'],
              b: ['0.00000000', '0', '0'],
            },
          },
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return originalFetch(url);
    };

    const tickers = await fetchKrakenTickers();
    const btc = tickers.find((t) => t.base === 'BTC');
    const acx = tickers.find((t) => t.symbol === 'ACXEUR');
    expect(btc).toBeDefined();
    expect(acx).toBeUndefined();
  });

  it('fetchCryptoQuote filters dead markets and cascades cleanly', async () => {
    const aggregator = await import('../lib/market-engine/crypto-pulse/aggregator');
    vi.spyOn(aggregator, 'findCryptoAsset').mockResolvedValue(null);

    globalThis.fetch = async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('okx.com/api/v5/market/ticker')) {
        // Return dead AUDF on OKX (empty bid/ask)
        return new Response(JSON.stringify({
          data: [{
            instId: 'AUDF-USDT',
            last: '0.7144',
            open24h: '0.7144',
            bidPx: '',
            askPx: '',
            ts: Date.now().toString(),
          }],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (u.includes('bitget.com/api/v2/spot/market/tickers')) {
        return new Response(JSON.stringify({ code: '00000', data: [] }), { status: 200 });
      }
      if (u.includes('binance.vision/api/v3/ticker/24hr')) {
        // Return 404 for AUDF on Binance
        return new Response(JSON.stringify({ code: -1121, msg: 'Invalid symbol' }), { status: 400 });
      }
      if (u.includes('coinbase.com/products')) {
        // Return 404 for AUDF on Coinbase
        return new Response(JSON.stringify({ message: 'NotFound' }), { status: 404 });
      }
      return originalFetch(url);
    };

    const quote = await fetchCryptoQuote('AUDF-USDT');
    expect(quote).toBeNull();
  });

  it('fetchCryptoQuote resolves Bitget quote with exact last - open price change', async () => {
    const aggregator = await import('../lib/market-engine/crypto-pulse/aggregator');
    vi.spyOn(aggregator, 'findCryptoAsset').mockResolvedValue(null);

    globalThis.fetch = async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('spot/market/tickers')) {
        return new Response(JSON.stringify({
          code: '00000',
          data: [{
            symbol: 'BTCUSDT',
            open: '83500.00',
            lastPr: '86500.00',
            change24h: '0.0359',
            changeUtc24h: '0.0210',
            high24h: '87000.00',
            low24h: '83000.00',
            baseVolume: '3500',
            bidPr: '86499.00',
            askPr: '86501.00',
            ts: Date.now().toString(),
          }],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return originalFetch(url);
    };

    const quote = await fetchCryptoQuote('BITGET:BTCUSDT');
    expect(quote).not.toBeNull();
    expect(quote.price).toBe(86500);
    // Verified: last (86500) - open (83500) = 3000, NOT the decimal ratio 0.0210
    expect(quote.change).toBe(3000);
    expect(quote.changePercent).toBeCloseTo(3.59, 2);
    expect(quote.fullExchangeName).toBe('Bitget');
  });

  it('fetchCryptoQuote labels the actual USDT quote when OKX substitutes a USD pair', async () => {
    const aggregator = await import('../lib/market-engine/crypto-pulse/aggregator');
    vi.spyOn(aggregator, 'findCryptoAsset').mockResolvedValue(null);

    let requestedInstId = '';
    globalThis.fetch = async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('okx.com/api/v5/market/ticker')) {
        const parsed = new URL(u);
        requestedInstId = parsed.searchParams.get('instId') ?? '';
        return new Response(JSON.stringify({
          data: [{
            instId: requestedInstId,
            last: '86500',
            open24h: '83500',
            bidPx: '86490',
            askPx: '86510',
            vol24h: '500',
            high24h: '87000',
            low24h: '83000',
            ts: Date.now().toString(),
          }],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return originalFetch(url);
    };

    const quote = await fetchCryptoQuote('OKX:BTC-USD');
    expect(quote).not.toBeNull();
    expect(requestedInstId).toBe('BTC-USDT');
    expect(quote.price).toBe(86500);
    expect(quote.currency).toBe('USDT');
    expect(quote.source).toBe('OKX');
  });
});
