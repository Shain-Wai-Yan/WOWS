/**
 * Tests for logo source resolution.
 *
 * The bug these exist to prevent: Yahoo writes crypto pairs as `BTC-USD` and
 * the logo CDN files them as `BTCUSD`, so passing the symbol through unchanged
 * 404'd for nearly every coin and the crypto tab rendered as a column of
 * monogram plates. The rewrite is easy to break again and invisible when it
 * breaks — nothing errors, the logos just quietly stop appearing.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  chartInstrumentLogoUrl,
  displaySymbol,
  instrumentLogoUrl,
  logoCdnBaseUrl,
  logoSources,
  runtimeLogoUrl,
  staticLogoUrl,
} from '../lib/symbol-logo.ts';
import { STATIC_LOGO_PATHS } from '../lib/static-logos.generated.ts';
import { parseCryptoSymbol } from '../lib/instruments/crypto-symbol.ts';

describe('parseCryptoSymbol', () => {
  test('splits a Yahoo crypto pair', () => {
    assert.deepEqual(parseCryptoSymbol('BTC-USD'), { base: 'BTC', quote: 'USD' });
  });

  test('handles non-USD quotes', () => {
    assert.deepEqual(parseCryptoSymbol('ETH-EUR'), { base: 'ETH', quote: 'EUR' });
  });

  test("strips Yahoo's collision id", () => {
    // Yahoo appends a numeric id when two assets want the same ticker.
    assert.deepEqual(parseCryptoSymbol('HYPE32196-USD'), { base: 'HYPE', quote: 'USD' });
    assert.deepEqual(parseCryptoSymbol('TON11419-USD'), { base: 'TON', quote: 'USD' });
  });

  test('keeps a short trailing digit that is part of the name', () => {
    // USDT0 is its own token. Stripping the 0 would silently show it Tether's
    // logo, which is worse than showing none.
    assert.deepEqual(parseCryptoSymbol('USDT0-USD'), { base: 'USDT0', quote: 'USD' });
  });

  test('returns null for an equity ticker', () => {
    assert.equal(parseCryptoSymbol('AAPL'), null);
    assert.equal(parseCryptoSymbol('NVDA'), null);
  });

  test('returns null for an exchange-qualified or class-suffixed ticker', () => {
    // `BRK.B` and `NASDAQ:AAPL` must not be mistaken for pairs.
    assert.equal(parseCryptoSymbol('BRK.B'), null);
    assert.equal(parseCryptoSymbol('NASDAQ:AAPL'), null);
  });
});

describe('logoSources', () => {
  test('resolves a crypto pair through the shared bare-asset icon set', () => {
    const [first] = logoSources('BTC-USD');
    assert.match(first, /^https:\/\/static\.okx\.com\/.*\/btc\.png$/);
    assert.doesNotMatch(first, /BTC-USD/, 'the dash is what used to 404');
  });

  test('resolves stablecoins like USDC and USDT through bare-asset icon set without empty string truncation', () => {
    const [usdcFirst] = logoSources('USDC');
    assert.match(usdcFirst, /\/usdc\.png$/);
    const [usdtFirst] = logoSources('USDT');
    assert.match(usdtFirst, /\/usdt\.png$/);
  });

  test('offers a second crypto source keyed on the bare base symbol', () => {
    const sources = logoSources('SHIB-USD');
    assert.ok(sources.some((source) => source.endsWith('/shib.png')));
    assert.ok(sources.some((source) => source.endsWith('/shib@2x.png')));
  });

  test('carries the collision-id strip into both sources', () => {
    const sources = logoSources('HYPE32196-USD');
    assert.match(sources[0], /icon\/hype\.png$/);
    assert.ok(sources.some((source) => source.endsWith('/hype@2x.png')));
  });

  test('gives an equity the same primary and fallback sources used by the screener', () => {
    const sources = logoSources('AAPL');
    assert.match(sources[0], /image-stock\/AAPL\.png$/);
    assert.ok(sources.some((source) => /logos\/symbol\/AAPL\?format=png$/.test(source)));
    assert.ok(sources.some((source) => /logoapi\.sh\/ticker\/AAPL\.svg$/.test(source)));
  });

  test('uppercases an equity ticker', () => {
    assert.deepEqual(logoSources('aapl'), logoSources('AAPL'));
  });

  test('maps market indices and futures to liquid instrument logos', () => {
    assert.match(logoSources('^GSPC')[0], /logos\/symbol\/%5EGSPC\?format=png$/);
    assert.match(logoSources('^NDX')[0], /image-stock\/NDAQ\.png$/);
    assert.match(logoSources('GC=F')[0], /image-stock\/GLD\.png$/);
  });

  test('does not treat an unknown future as crypto when its upstream type is stale', () => {
    const sources = logoSources('XX=F', 'crypto');
    assert.match(sources[0], /image-stock\/XX%3DF\.png$/);
    assert.doesNotMatch(sources[0], /cryptocurrency-icons/);
  });

  test('removes an exchange prefix before resolving a chart logo', () => {
    assert.deepEqual(logoSources('NASDAQ:AAPL'), logoSources('AAPL'));
  });

  test('resolves known overseas listings and preserves the exchange for unknown instruments', () => {
    assert.equal(logoSources('TSE:7203')[0], logoSources('TM')[0]);
    assert.equal(logoSources('BMV:AAPL')[0], logoSources('AAPL.MX')[0]);
    assert.match(logoSources('TSE:1234')[0], /1234\.T\.png$/);
    assert.match(logoSources('AIR')[0], /image-stock\/AIR\.png$/);
    assert.match(logoSources('AIR.PA')[0], /image-stock\/AIR\.PA\.png$/);
  });

  test('distinguishes stocks, crypto and indices that share a ticker', () => {
    assert.match(logoSources('DASH', 'Stock')[0], /image-stock\/DASH\.png$/);
    assert.match(logoSources('DASH', 'Crypto')[0], /icon\/dash\.png$/);
    assert.match(logoSources('KRAKEN:XBTUSD')[0], /icon\/btc\.png$/);
    assert.match(logoSources('SPX', 'Crypto')[0], /icon\/spx\.png$/);
    assert.match(logoSources('SPX', 'index')[0], /logos\/symbol\/%5EGSPC\?format=png$/);
    assert.ok(logoSources('BRK.B').some((source) => source.endsWith('/BRK-B.png')));
  });

  test('serves bounded popular logos from configured R2 CDN and falls back cleanly to /api/logo', () => {
    for (const urlPath of Object.values(STATIC_LOGO_PATHS)) {
      assert.match(urlPath, /^\/logos\/v1\/(stock|crypto)\/[A-Za-z0-9._-]+\.[0-9a-f]{8}\.png$/);
    }

    const prevCdn = process.env.NEXT_PUBLIC_LOGO_CDN_URL;
    try {
      delete process.env.NEXT_PUBLIC_LOGO_CDN_URL;
      assert.equal(logoCdnBaseUrl(), null);
      assert.equal(staticLogoUrl('AAPL', 'stock'), null);
      assert.match(instrumentLogoUrl('KRAKEN:XBTUSD'), /^\/api\/logo\?symbol=BTC&type=crypto&v=\d+$/);
      assert.match(chartInstrumentLogoUrl('AAPL', 'stock'), /^\/api\/logo\?symbol=AAPL&type=stock&v=\d+&placeholder=1$/);

      process.env.NEXT_PUBLIC_LOGO_CDN_URL = 'https://logos.wows.shainwaiyan.com/';
      assert.equal(logoCdnBaseUrl(), 'https://logos.wows.shainwaiyan.com');
      const request = instrumentLogoUrl('KRAKEN:XBTUSD');
      assert.equal(request, instrumentLogoUrl('COINBASE:BTC-USD', 'Crypto'));
      assert.equal(request, staticLogoUrl('BTC', 'crypto'));
      assert.match(request, /^https:\/\/logos\.wows\.shainwaiyan\.com\/logos\/v1\/crypto\/BTC\.[0-9a-f]{8}\.png$/);
      assert.equal(chartInstrumentLogoUrl('NASDAQ:AAPL', 'stock'), staticLogoUrl('AAPL', 'stock'));
      assert.equal(chartInstrumentLogoUrl('KRAKEN:XBTUSD', 'crypto'), request);

      assert.match(instrumentLogoUrl('ALAB', 'stock'), /^\/api\/logo\?symbol=ALAB&type=stock&v=\d+$/);
      assert.match(chartInstrumentLogoUrl('ALAB', 'stock'), /^\/api\/logo\?symbol=ALAB&type=stock&v=\d+&placeholder=1$/);
      assert.match(runtimeLogoUrl('KRAKEN:XBTUSD'), /^\/api\/logo\?symbol=BTC&type=crypto&v=\d+$/);
    } finally {
      if (prevCdn === undefined) {
        delete process.env.NEXT_PUBLIC_LOGO_CDN_URL;
      } else {
        process.env.NEXT_PUBLIC_LOGO_CDN_URL = prevCdn;
      }
    }

    for (const ticker of ['AAPL', 'AAPL.MX', 'GC=F', 'SPX', 'BTC-USD', 'HYPE-USD']) {
      assert.ok(logoSources(ticker).every((source) => source.startsWith('https://')), ticker);
    }
  });

  test('shares equivalent metadata URLs while preserving distinct provider queries', () => {
    const source = 'https://static2.finnhub.io/logo/ALAB.png?size=96';
    const request = instrumentLogoUrl('alab', 'stock', source);
    assert.equal(request, instrumentLogoUrl('NASDAQ:ALAB', undefined, 'https://STATIC2.FINNHUB.IO:443/logo/ALAB.png?size=96#icon'));
    assert.notEqual(request, instrumentLogoUrl('ALAB', 'stock', source.replace('96', '48')));
    assert.notEqual(request, instrumentLogoUrl('ALAB.MX', 'stock', source));
    assert.equal(runtimeLogoUrl('aapl', 'stock', 'https://static2.finnhub.io/logo/AAPL.png?size=96'), runtimeLogoUrl('NASDAQ:AAPL', undefined, 'https://STATIC2.FINNHUB.IO:443/logo/AAPL.png?size=96#icon'));
  });

  test('escapes a ticker that would otherwise break the URL', () => {
    // `BRK.B` is fine, but a stray `?` or `#` from bad upstream data must not
    // turn into query string or fragment.
    const source = new URL(logoSources('AA?PL').find((url) => url.includes('assets.parqet.com'))!);
    assert.equal(source.search, '?format=png');
    assert.match(source.pathname, /AA%3FPL$/);
  });

  test('never returns an empty chain', () => {
    for (const symbol of ['AAPL', 'BTC-USD', 'X', 'BRK.B']) {
      assert.ok(logoSources(symbol).length > 0, symbol);
    }
  });
});

describe('displaySymbol', () => {
  test('leaves an equity ticker alone', () => {
    assert.equal(displaySymbol('AAPL'), 'AAPL');
    assert.equal(displaySymbol('BRK.B'), 'BRK.B');
  });

  test('leaves an ordinary crypto pair alone', () => {
    assert.equal(displaySymbol('BTC-USD'), 'BTC-USD');
  });

  test('hides the collision id, which is machinery and not part of the name', () => {
    assert.equal(displaySymbol('HYPE32196-USD'), 'HYPE-USD');
    assert.equal(displaySymbol('CC37263-USD'), 'CC-USD');
  });

  test('keeps a digit that belongs to the token name', () => {
    assert.equal(displaySymbol('USDT0-USD'), 'USDT0-USD');
  });
});
