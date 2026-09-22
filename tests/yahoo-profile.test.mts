import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseYahooCompanyProfile } from '../lib/providers/yahoo-profile.ts';

test('selects exact international listing metadata from Yahoo search results', () => {
  const profile = parseYahooCompanyProfile('UBI.PA', { quotes: [
    { symbol: 'UBI', longname: 'Universal Biosensors', sector: 'Healthcare' },
    { symbol: 'UBI.PA', longname: 'Ubisoft Entertainment SA', sector: 'Communication Services', industry: 'Electronic Gaming & Multimedia' },
  ] });
  assert.deepEqual(profile, {
    symbol: 'UBI.PA',
    name: 'Ubisoft Entertainment SA',
    sector: 'Communication Services',
    industry: 'Electronic Gaming & Multimedia',
  });
});

test('rejects a search response without an exact symbol match', () => {
  assert.equal(parseYahooCompanyProfile('7974.T', { quotes: [{ symbol: '7974' }] }), null);
});

