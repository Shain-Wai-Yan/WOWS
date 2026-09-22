import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  COMMODITY_FUTURES,
  COMMODITY_FUTURES_BY_SYMBOL,
  COMMODITY_SYMBOLS,
} from '../lib/markets/commodity-futures.ts';

describe('commodity futures catalog', () => {
  test('contains unique Yahoo continuous-contract symbols', () => {
    assert.equal(new Set(COMMODITY_SYMBOLS).size, COMMODITY_SYMBOLS.length);
    assert.ok(COMMODITY_SYMBOLS.every((symbol) => /^[A-Z]{2,3}=F$/.test(symbol)));
  });

  test('covers the commodity groups shown by the market terminal', () => {
    for (const symbol of ['CL=F', 'BZ=F', 'NG=F', 'GC=F', 'SI=F', 'HG=F', 'ZC=F', 'KC=F', 'LE=F']) {
      assert.ok(COMMODITY_SYMBOLS.includes(symbol), `${symbol} should be warmed`);
      assert.equal(COMMODITY_FUTURES_BY_SYMBOL.get(symbol)?.symbol, symbol);
    }
  });

  test('keeps complete display metadata for every cacheable contract', () => {
    for (const future of COMMODITY_FUTURES) {
      assert.ok(future.name.endsWith('Futures'));
      assert.ok(future.sector.endsWith('futures'));
    }
  });
});
