import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseYahooFundamentals } from '../lib/providers/yahoo-fundamentals.ts';

test('takes the newest Yahoo international fundamental observations', () => {
  const point = (raw: number, currencyCode?: string) => ({ currencyCode, reportedValue: { raw } });
  const parsed = parseYahooFundamentals({ timeseries: { result: [
    { meta: { type: ['trailingMarketCap'] }, trailingMarketCap: [point(8e12, 'JPY'), point(9.6e12, 'JPY')] },
    { meta: { type: ['trailingPeRatio'] }, trailingPeRatio: [point(22.88)] },
    { meta: { type: ['trailingDilutedEPS'] }, trailingDilutedEPS: [point(364.51, 'JPY')] },
  ] } });
  assert.deepEqual(parsed, {
    marketCap: 9.6e12,
    peRatio: 22.88,
    eps: 364.51,
    dividendPerShare: null,
    currency: 'JPY',
    epsGrowthYoY: null,
  });
});

test('calculates YoY EPS growth when trailing Diluted EPS history is available', () => {
  const point = (raw: number) => ({ reportedValue: { raw } });
  const parsed = parseYahooFundamentals({ timeseries: { result: [
    {
      meta: { type: ['trailingDilutedEPS'] },
      trailingDilutedEPS: [
        point(6.0), // 4 quarters ago
        point(6.5),
        point(7.0),
        point(7.5),
        point(8.4), // latest: (8.4 - 6.0) / 6.0 * 100 = 40%
      ],
    },
  ] } });
  assert.equal(parsed?.epsGrowthYoY, 40);
});

