import assert from 'node:assert/strict';
import { test } from 'node:test';

import { instrumentClassification } from '../lib/markets/instrument-classification.ts';

test('classifies broad-market, commodity and thematic ETFs', () => {
  assert.equal(instrumentClassification('SPY')?.sector, 'Large-cap equity ETF');
  assert.equal(instrumentClassification('GLD')?.sector, 'Precious metals ETF');
  assert.equal(instrumentClassification('USO')?.sector, 'Energy commodity ETF');
  assert.equal(instrumentClassification('AIQ')?.sector, 'Technology thematic ETF');
  assert.equal(instrumentClassification('AAPL'), undefined);
});
