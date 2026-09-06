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
  averageVolume,
  thresholdUnit,
  VOLUME_LOOKBACK_DAYS,
  VOLUME_MIN_SAMPLES,
} from '../lib/alerts/engine.ts';

describe('parseSymbol', () => {
  test('normalises case and surrounding space', () => {
    assert.deepEqual(parseSymbol('  aapl '), { value: 'AAPL' });
  });

  test('accepts the punctuation real tickers use', () => {
    assert.deepEqual(parseSymbol('VOD.L'), { value: 'VOD.L' });
    assert.deepEqual(parseSymbol('BTC-USD'), { value: 'BTC-USD' });
    assert.deepEqual(parseSymbol('BRK.B'), { value: 'BRK.B' });
    assert.deepEqual(parseSymbol('GC=F'), { value: 'GC=F' });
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

// ── percentChange ────────────────────────────────────────────────────────────

describe('shouldTrigger — percentChange', () => {
  const rule = { condition: 'percentChange' as const, threshold: 5 };

  test('fires on a move of the threshold size in either direction', () => {
    assert.equal(shouldTrigger(rule, { price: 100, changePercent: 5 }), true);
    assert.equal(shouldTrigger(rule, { price: 100, changePercent: -5 }), true);
    assert.equal(shouldTrigger(rule, { price: 100, changePercent: 9.4 }), true);
    assert.equal(shouldTrigger(rule, { price: 100, changePercent: -12 }), true);
  });

  test('stays quiet inside the threshold', () => {
    assert.equal(shouldTrigger(rule, { price: 100, changePercent: 4.99 }), false);
    assert.equal(shouldTrigger(rule, { price: 100, changePercent: -4.99 }), false);
    assert.equal(shouldTrigger(rule, { price: 100, changePercent: 0 }), false);
  });

  test('a missing or junk changePercent reads as "not yet", never as a fire', () => {
    assert.equal(shouldTrigger(rule, { price: 100 }), false);
    assert.equal(shouldTrigger(rule, { price: 100, changePercent: NaN }), false);
    assert.equal(shouldTrigger(rule, { price: 100, changePercent: Infinity }), false);
    // A bare price cannot answer this question at all.
    assert.equal(shouldTrigger(rule, 100), false);
  });

  test('does not depend on the price being sane — the move is the signal', () => {
    assert.equal(shouldTrigger(rule, { price: 0, changePercent: 20 }), true);
  });
});

// ── volumeSpike ──────────────────────────────────────────────────────────────

describe('shouldTrigger — volumeSpike', () => {
  const rule = { condition: 'volumeSpike' as const, threshold: 3 };

  test('fires at exactly the multiple and above', () => {
    assert.equal(shouldTrigger(rule, { price: 10, volume: 300, averageVolume: 100 }), true);
    assert.equal(shouldTrigger(rule, { price: 10, volume: 900, averageVolume: 100 }), true);
  });

  test('stays quiet below it', () => {
    assert.equal(shouldTrigger(rule, { price: 10, volume: 299, averageVolume: 100 }), false);
  });

  test('needs both sides — a baseline of zero must not divide the world by nothing', () => {
    assert.equal(shouldTrigger(rule, { price: 10, volume: 300, averageVolume: 0 }), false);
    assert.equal(shouldTrigger(rule, { price: 10, volume: 300 }), false);
    assert.equal(shouldTrigger(rule, { price: 10, averageVolume: 100 }), false);
    assert.equal(shouldTrigger(rule, { price: 10, volume: 0, averageVolume: 100 }), false);
    assert.equal(shouldTrigger(rule, { price: 10, volume: NaN, averageVolume: 100 }), false);
  });
});

describe('averageVolume', () => {
  test('excludes the most recent bar, so today is not averaged into its own baseline', () => {
    // Six prior days at 100, then a 10× day. Including today would lift the
    // baseline to 228 and turn a 10× spike into a 4.4× one.
    assert.equal(averageVolume([100, 100, 100, 100, 100, 100, 1000]), 100);
  });

  test('skips nulls rather than counting a market holiday as zero volume', () => {
    assert.equal(averageVolume([100, null, 100, undefined, 100, 100, 100, 999]), 100);
  });

  test('returns null when too little history survives to mean anything', () => {
    assert.equal(averageVolume([100, 100, 999]), null);
    assert.equal(averageVolume([999]), null);
    assert.equal(averageVolume([]), null);
    assert.equal(averageVolume([null, null, null, null, null, null, 999]), null);
  });

  test('honours the lookback window', () => {
    // 30 prior days: the first 10 at 1000, the last 20 at 100.
    const series = [...Array(10).fill(1000), ...Array(20).fill(100), 5000];
    assert.equal(averageVolume(series), 100);
    assert.equal(averageVolume(series, { lookback: 30 }), 400);
  });

  test('exactly the minimum sample count is enough', () => {
    const series = [...Array(VOLUME_MIN_SAMPLES).fill(200), 999];
    assert.equal(averageVolume(series), 200);
    assert.equal(averageVolume([...Array(VOLUME_MIN_SAMPLES - 1).fill(200), 999]), null);
  });

  test('the default window is the documented one', () => {
    const series = [...Array(VOLUME_LOOKBACK_DAYS + 5).fill(0).map((_, i) => (i < 5 ? 1000 : 100)), 1];
    assert.equal(averageVolume(series), 100);
  });
});

// ── condition-aware validation and labelling ─────────────────────────────────

describe('parseThreshold — per condition', () => {
  test('price conditions keep their original bounds', () => {
    assert.deepEqual(parseThreshold('250.5', 'above'), { value: 250.5 });
    assert.equal('error' in parseThreshold('0', 'below'), true);
    assert.equal('error' in parseThreshold('abc'), true);
  });

  test('percentChange rejects zero and the absurd', () => {
    assert.deepEqual(parseThreshold('5', 'percentChange'), { value: 5 });
    assert.deepEqual(parseThreshold('0.5', 'percentChange'), { value: 0.5 });
    assert.equal('error' in parseThreshold('0', 'percentChange'), true);
    assert.equal('error' in parseThreshold('-5', 'percentChange'), true);
    assert.equal('error' in parseThreshold('5000', 'percentChange'), true);
  });

  test('volumeSpike refuses a multiple that would fire on an ordinary day', () => {
    assert.deepEqual(parseThreshold('3', 'volumeSpike'), { value: 3 });
    assert.deepEqual(parseThreshold('1.2', 'volumeSpike'), { value: 1.2 });
    assert.equal('error' in parseThreshold('1', 'volumeSpike'), true);
    assert.equal('error' in parseThreshold('0.5', 'volumeSpike'), true);
    assert.equal('error' in parseThreshold('500', 'volumeSpike'), true);
  });

  test('the error text names the unit the user is being asked for', () => {
    const pct = parseThreshold('abc', 'percentChange');
    const vol = parseThreshold('abc', 'volumeSpike');
    assert.match('error' in pct ? pct.error : '', /percentage/i);
    assert.match('error' in vol ? vol.error : '', /multiple/i);
  });
});

describe('thresholdUnit', () => {
  test('matches what each condition actually measures', () => {
    assert.equal(thresholdUnit('above'), '$');
    assert.equal(thresholdUnit('below'), '$');
    assert.equal(thresholdUnit('percentChange'), '%');
    assert.equal(thresholdUnit('volumeSpike'), '×');
  });
});

describe('describeAlert — new conditions', () => {
  test('reads as a sentence for every condition', () => {
    assert.equal(describeAlert('AAPL', { condition: 'above', threshold: 250 }), 'AAPL rises above $250.00');
    assert.equal(describeAlert('AAPL', { condition: 'percentChange', threshold: 5 }), 'AAPL moves 5% in a day');
    assert.equal(
      describeAlert('AAPL', { condition: 'volumeSpike', threshold: 3 }),
      'AAPL trades 3× its average volume',
    );
  });
});

describe('firesImmediately — sample form', () => {
  test('accepts a full sample, not just a price', () => {
    const rule = { condition: 'percentChange' as const, threshold: 5 };
    assert.equal(firesImmediately(rule, { price: 100, changePercent: 7 }), true);
    assert.equal(firesImmediately(rule, { price: 100, changePercent: 1 }), false);
    assert.equal(firesImmediately(rule, null), false);
  });
});
