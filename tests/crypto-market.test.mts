import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { resolveCoinId, getCryptoMarketCap } from '../lib/actions/crypto-market.actions.ts';

describe('Crypto Market Actions', () => {
  test('resolveCoinId maps statically known symbols without searching', async () => {
    const btc = await resolveCoinId('BTCUSDT');
    assert.equal(btc, 'bitcoin');

    const eth = await resolveCoinId('ETHUSD');
    assert.equal(eth, 'ethereum');

    const sol = await resolveCoinId('OKX:SOL-USDT');
    assert.equal(sol, 'solana');
  });

  test('resolveCoinId returns null for totally invalid symbols', async (t) => {
    t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 404 }));
    const fake = await resolveCoinId('NONEXISTENTCOIN9999XYZUSDT');
    assert.equal(fake, null);
  });

  test('getCryptoMarketCap resolves native exchange valuation for top assets', async (t) => {
    t.mock.method(globalThis, 'fetch', async () => new Response(
      JSON.stringify({ symbol: 'BTCUSDT', price: '84000' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ));
    const cap = await getCryptoMarketCap('BTCUSDT');
    assert.ok(cap, 'Should return market cap for BTC');
    assert.equal(cap.currency, 'USD');
    assert.ok(cap.marketCap > 1e11, 'BTC cap should exceed $100B');
  });
});
