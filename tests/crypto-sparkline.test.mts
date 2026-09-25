import test from 'node:test';
import assert from 'node:assert/strict';
import { closeSeries, parseSparklineRequest } from '../lib/market-engine/sparkline-history.ts';

test('crypto sparkline normalizes candle order, duplicates, and limits', () => {
  assert.deepEqual(
    closeSeries([[3000, 3], [1000, 1], [2000, 2], [2000, 2.5]], 2),
    [2.5, 3],
  );
});

test('crypto sparkline rejects untrusted venue and pair parameters', () => {
  assert.equal(parseSparklineRequest('http://localhost/api?venue=evil&base=BTC&quote=USDT'), null);
  assert.equal(parseSparklineRequest('http://localhost/api?venue=binance&base=BTC%2F..&quote=USDT'), null);
  assert.equal(parseSparklineRequest('http://localhost/api?venue=binance&base=BTC&quote=USDT&window=year'), null);
});

test('crypto sparkline accepts only supported exchange windows', () => {
  assert.deepEqual(
    parseSparklineRequest('http://localhost/api?venue=binance&base=btc&quote=usdt&window=7d'),
    { venue: 'binance', base: 'BTC', quote: 'USDT', windowName: '7d' },
  );
});
