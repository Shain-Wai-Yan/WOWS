import assert from 'node:assert/strict';
import { test } from 'node:test';

import { supportsCorporateEvents } from '../lib/corporate-events.ts';

test('company events accept stock tickers used by the application', () => {
  assert.equal(supportsCorporateEvents('AAPL'), true);
  assert.equal(supportsCorporateEvents('BRK-B'), true);
  assert.equal(supportsCorporateEvents('7974.T'), true);
});

test('company events reject futures before making a provider request', () => {
  assert.equal(supportsCorporateEvents('CL=F'), false);
  assert.equal(supportsCorporateEvents('gc=f'), false);
});
