/**
 * The alert engine decides whether to email someone about their money, off a
 * number fetched from a free-tier API that can and does return junk. These
 * tests exist for the junk cases as much as the happy path — a rule that fires
 * on NaN is worse than one that never fires, because the user stops trusting
 * every alert after the first bogus one.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldTrigger,
  parseThreshold,
  parseSymbol,
  firesImmediately,
  describeAlert,
  groupBySymbol,
} from '../lib/alerts/engine.ts';

describe('parseSymbol', () => {
  test('normalises case and surrounding space', () => {
    assert.deepEqual(parseSymbol('  aapl '), { value: 'AAPL' });
  });

  test('accepts the punctuation real tickers use', () => {
    assert.deepEqual(parseSymbol('VOD.L'), { value: 'VOD.L' });
    assert.deepEqual(parseSymbol('BTC-USD'), { value: 'BTC-USD' });
    assert.deepEqual(parseSymbol('BRK.B'), { value: 'BRK.B' });
  });

  test('rejects anything that could reshape a URL or an email body', () => {
    // The symbol reaches a provider URL and an HTML email template, so these
    // are the two places a bad one would land.
    for (const bad of [
      '<img src=x onerror=alert(1)>',
      'AAPL?token=leak',
      'AAPL/../../etc',
      'AAPL&extra=1',
      'AAPL MSFT',
      'AAPL#frag',
    ]) {
      const result = parseSymbol(bad);
      assert.ok('error' in result, `expected ${bad} to be rejected`);
    }
  });

  test('rejects empty and absent input', () => {
    for (const bad of ['', '   ', null, undefined]) {
      assert.ok('error' in parseSymbol(bad), `expected ${String(bad)} to be rejected`);
    }
  });

  test('rejects a symbol longer than any real ticker', () => {
    assert.ok('error' in parseSymbol('A'.repeat(16)));
    assert.deepEqual(parseSymbol('A'.repeat(15)), { value: 'A'.repeat(15) });
  });
});

describe('shouldTrigger', () => {
  test('fires when the price moves past the level', () => {
    assert.equal(shouldTrigger({ condition: 'above', threshold: 250 }, 251), true);
    assert.equal(shouldTrigger({ condition: 'below', threshold: 250 }, 249), true);
  });

  test('does not fire on the wrong side of the level', () => {
    assert.equal(shouldTrigger({ condition: 'above', threshold: 250 }, 249), false);
    assert.equal(shouldTrigger({ condition: 'below', threshold: 250 }, 251), false);
  });

  test('is inclusive at the level itself', () => {
    // "Tell me when it hits 250" means at 250. Exclusive comparison would skip
    // an alert on a stock that touched the number exactly and reversed.
    assert.equal(shouldTrigger({ condition: 'above', threshold: 250 }, 250), true);
    assert.equal(shouldTrigger({ condition: 'below', threshold: 250 }, 250), true);
  });

  test('never fires on a price that is not a usable number', () => {
    // A failed Yahoo quote parses to NaN. Every comparison against NaN is
    // false, so an `above` alert would look like "not yet" -- but a `below`
    // alert written as `!(price > threshold)` would have fired on garbage.
    for (const bad of [NaN, Infinity, -Infinity, 0, -10]) {
      assert.equal(shouldTrigger({ condition: 'above', threshold: 250 }, bad), false, `above @ ${bad}`);
      assert.equal(shouldTrigger({ condition: 'below', threshold: 250 }, bad), false, `below @ ${bad}`);
    }
  });

  test('never fires on a threshold that is not a usable number', () => {
    assert.equal(shouldTrigger({ condition: 'above', threshold: NaN }, 250), false);
    assert.equal(shouldTrigger({ condition: 'below', threshold: Infinity }, 250), false);
  });
});

describe('parseThreshold', () => {
  test('accepts numbers and numeric strings', () => {
    assert.deepEqual(parseThreshold(250), { value: 250 });
    assert.deepEqual(parseThreshold('250.75'), { value: 250.75 });
    assert.deepEqual(parseThreshold('  99 '), { value: 99 });
  });

  test('rejects anything that is not a positive finite price', () => {
    for (const bad of ['', '  ', 'abc', null, undefined, {}, NaN, Infinity, 0, -5]) {
      const result = parseThreshold(bad);
      assert.ok('error' in result, `expected an error for ${JSON.stringify(bad)}`);
    }
  });

  test('rejects an absurdly large price', () => {
    // Guards against a fat-fingered paste turning into a permanently dormant alert.
    assert.ok('error' in parseThreshold(1e13));
  });
});

describe('firesImmediately', () => {
  test('flags an alert already satisfied at the current price', () => {
    assert.equal(firesImmediately({ condition: 'below', threshold: 300 }, 290), true);
    assert.equal(firesImmediately({ condition: 'above', threshold: 300 }, 290), false);
  });

  test('says no when there is no price to compare against', () => {
    assert.equal(firesImmediately({ condition: 'above', threshold: 300 }, null), false);
  });
});

describe('describeAlert', () => {
  test('reads as a sentence and always shows two decimals', () => {
    assert.equal(describeAlert('AAPL', { condition: 'above', threshold: 250 }), 'AAPL rises above $250.00');
    assert.equal(describeAlert('BTC', { condition: 'below', threshold: 60000.5 }), 'BTC falls below $60000.50');
  });
});

describe('groupBySymbol', () => {
  test('collapses many users watching one symbol into a single bucket', () => {
    // This is the whole point: without it, 200 users watching AAPL is 200
    // identical upstream quote requests every minute.
    const grouped = groupBySymbol([
      { symbol: 'AAPL', userId: 'a' },
      { symbol: 'AAPL', userId: 'b' },
      { symbol: 'MSFT', userId: 'c' },
    ]);

    assert.equal(grouped.size, 2);
    assert.equal(grouped.get('AAPL')?.length, 2);
    assert.equal(grouped.get('MSFT')?.length, 1);
  });

  test('treats casing as the same symbol', () => {
    const grouped = groupBySymbol([{ symbol: 'aapl' }, { symbol: 'AAPL' }]);

    assert.equal(grouped.size, 1);
    assert.equal(grouped.get('AAPL')?.length, 2);
  });

  test('returns nothing for no alerts', () => {
    assert.equal(groupBySymbol([]).size, 0);
  });
});
