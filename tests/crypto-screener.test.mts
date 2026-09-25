import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTvCompact,
  formatCryptoScreenerPrice,
  formatCryptoPercent,
  CRYPTO_CATEGORY_TAGS,
} from '../lib/market-engine/crypto-screener.ts';

test('formatTvCompact formats values in exact TradingView compact style', () => {
  // Trillions
  assert.equal(formatTvCompact(1_700_000_000_000), '1.7 T');
  assert.equal(formatTvCompact(1_770_000_000_000), '1.77 T');

  // Billions
  assert.equal(formatTvCompact(328_440_000_000), '328.44 B');
  assert.equal(formatTvCompact(69_000_000_000), '69 B');
  assert.equal(formatTvCompact(100_000_000_000), '100 B');
  assert.equal(formatTvCompact(15_030_000_000), '15.03 B');

  // Millions
  assert.equal(formatTvCompact(20_090_000), '20.09 M');
  assert.equal(formatTvCompact(21_000_000), '21 M');
  assert.equal(formatTvCompact(484_160_000), '484.16 M');

  // Edge cases
  assert.equal(formatTvCompact(null), '—');
  assert.equal(formatTvCompact(undefined), '—');
  assert.equal(formatTvCompact(0), '—');
  assert.equal(formatTvCompact(-500), '—');
  assert.equal(formatTvCompact(NaN), '—');
});

test('formatCryptoScreenerPrice formats prices matching TradingView reference', () => {
  assert.equal(formatCryptoScreenerPrice(84510), '84,510');
  assert.equal(formatCryptoScreenerPrice(2690.49), '2,690.49');
  assert.equal(formatCryptoScreenerPrice(1541.0), '1,541');
  assert.equal(formatCryptoScreenerPrice(777.62), '777.62');
  assert.equal(formatCryptoScreenerPrice(117.41), '117.41');
  assert.equal(formatCryptoScreenerPrice(91.43), '91.43');
  assert.equal(formatCryptoScreenerPrice(0.99971), '0.99971');
  assert.equal(formatCryptoScreenerPrice(0.0963), '0.0963');
  assert.equal(formatCryptoScreenerPrice(0.33997153), '0.33997153');

  // Edge cases
  assert.equal(formatCryptoScreenerPrice(null), '—');
  assert.equal(formatCryptoScreenerPrice(undefined), '—');
  assert.equal(formatCryptoScreenerPrice(0), '—');
  assert.equal(formatCryptoScreenerPrice(-10), '—');
});

test('formatCryptoPercent correctly renders signs and semantic colors', () => {
  const up = formatCryptoPercent(0.15);
  assert.equal(up.text, '+0.15%');
  assert.ok(up.color.includes('emerald'));

  const down = formatCryptoPercent(-0.08);
  assert.equal(down.text, '-0.08%');
  assert.ok(down.color.includes('rose'));

  const zero = formatCryptoPercent(0);
  assert.equal(zero.text, '0.00%');

  const missing = formatCryptoPercent(null);
  assert.equal(missing.text, '—');
});

test('CRYPTO_CATEGORY_TAGS accurately maps key crypto sectors', () => {
  assert.equal(CRYPTO_CATEGORY_TAGS['BTC'], 'Layer 1');
  assert.equal(CRYPTO_CATEGORY_TAGS['ETH'], 'Layer 1');
  assert.equal(CRYPTO_CATEGORY_TAGS['SOL'], 'Layer 1');
  assert.equal(CRYPTO_CATEGORY_TAGS['UNI'], 'DeFi');
  assert.equal(CRYPTO_CATEGORY_TAGS['AAVE'], 'DeFi');
  assert.equal(CRYPTO_CATEGORY_TAGS['DOGE'], 'Meme');
  assert.equal(CRYPTO_CATEGORY_TAGS['PEPE'], 'Meme');
  assert.equal(CRYPTO_CATEGORY_TAGS['TAO'], 'AI & Data');
  assert.equal(CRYPTO_CATEGORY_TAGS['RENDER'], 'AI & Data');
  assert.equal(CRYPTO_CATEGORY_TAGS['ARB'], 'Layer 2');
  assert.equal(CRYPTO_CATEGORY_TAGS['USDT'], 'Stablecoins');
  assert.equal(CRYPTO_CATEGORY_TAGS['USDC'], 'Stablecoins');
});
