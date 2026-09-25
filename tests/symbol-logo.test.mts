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

import {
  displaySymbol,
  logoSources,
  monogram,
} from '../lib/symbol-logo.ts';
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
    assert.match(first, /color\/btc\.png$/);
    assert.doesNotMatch(first, /BTC-USD/, 'the dash is what used to 404');
  });

  test('resolves stablecoins like USDC and USDT through bare-asset icon set without empty string truncation', () => {
    const [usdcFirst] = logoSources('USDC');
    assert.match(usdcFirst, /color\/usdc\.png$/);
    const [usdtFirst] = logoSources('USDT');
    assert.match(usdtFirst, /color\/usdt\.png$/);
  });

  test('offers a second crypto source keyed on the bare base symbol', () => {
    const sources = logoSources('SHIB-USD');
    assert.equal(sources.length, 2);
    assert.match(sources[1], /icons\/shib@2x\.png$/);
  });

  test('carries the collision-id strip into both sources', () => {
    const sources = logoSources('HYPE32196-USD');
    assert.match(sources[0], /color\/hype\.png$/);
    assert.match(sources[1], /icons\/hype@2x\.png$/);
  });

  test('gives an equity the same primary and fallback sources used by the screener', () => {
    const sources = logoSources('AAPL');
    assert.equal(sources.length, 2);
    assert.match(sources[0], /logos\/symbol\/AAPL\?format=png$/);
    assert.match(sources[1], /image-stock\/AAPL\.png$/);
  });

  test('uppercases an equity ticker', () => {
    assert.match(logoSources('aapl')[0], /logos\/symbol\/AAPL\?format=png$/);
  });

  test('maps market indices and futures to liquid instrument logos', () => {
    assert.match(logoSources('^GSPC')[0], /logos\/symbol\/%5EGSPC\?format=png$/);
    assert.match(logoSources('^NDX')[0], /image-stock\/NDAQ\.png$/);
    assert.match(logoSources('GC=F')[0], /^data:image\/svg\+xml;base64,/);
  });

  test('does not treat an unknown future as crypto when its upstream type is stale', () => {
    const sources = logoSources('XX=F', 'crypto');
    assert.match(sources[0], /logos\/symbol\/XX%3DF\?format=png$/);
    assert.doesNotMatch(sources[0], /cryptocurrency-icons/);
  });

  test('removes an exchange prefix before resolving a chart logo', () => {
    assert.match(logoSources('NASDAQ:AAPL')[0], /logos\/symbol\/AAPL\?format=png$/);
  });

  test('escapes a ticker that would otherwise break the URL', () => {
    // `BRK.B` is fine, but a stray `?` or `#` from bad upstream data must not
    // turn into query string or fragment.
    const source = new URL(logoSources('AA?PL')[0]);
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

describe('monogram', () => {
  test('uses the first two letters of an equity ticker', () => {
    assert.equal(monogram('AAPL'), 'AA');
  });

  test('drops the pair suffix for crypto', () => {
    assert.equal(monogram('BTC-USD'), 'BT');
  });

  test('drops the collision id too', () => {
    assert.equal(monogram('CC37263-USD'), 'CC');
  });

  test('drops a share-class suffix', () => {
    assert.equal(monogram('BRK.B'), 'BR');
  });

  test('survives a one-character ticker', () => {
    assert.equal(monogram('F'), 'F');
  });

  test('resolves proper monogram for bare stablecoins and qualified stablecoins', () => {
    assert.equal(monogram('USDC'), 'US');
    assert.equal(monogram('USDT'), 'US');
    assert.equal(monogram('-USDC'), 'US');
    assert.equal(monogram('BINANCE:USDC'), 'US');
    assert.equal(monogram('BINANCE:USDCUSDT'), 'US');
  });
});
