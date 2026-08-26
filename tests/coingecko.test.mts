import { test, describe, mock } from 'node:test';
import assert from 'node:assert/strict';
import { resolveCoinId, getCryptoMarketCap } from '../lib/actions/coingecko.actions.ts';

describe('CoinGecko Actions', () => {
  test('resolveCoinId maps statically known symbols without searching', async () => {
    // We shouldn't need a mock if it hits the static map
    const btc = await resolveCoinId('BTCUSDT');
    assert.equal(btc, 'bitcoin');

    const eth = await resolveCoinId('ETHUSD');
    assert.equal(eth, 'ethereum');
  });

  test('resolveCoinId returns null for totally invalid symbols', async () => {
    // This will hit the network unless mocked, but it's a safe query
    const fake = await resolveCoinId('FAKECOINUSDT');
    assert.equal(fake, null);
  });
});
