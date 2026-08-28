import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { resolveContextPlan } from '../lib/ai-analyst/context-intent.ts';

describe('AI analyst context intent', () => {
  test('skips context for educational questions', () => {
    assert.equal(resolveContextPlan('Explain P/E ratio').scope, 'none');
    assert.equal(resolveContextPlan('What is beta?').scope, 'none');
  });

  test('loads news for current ticker questions', () => {
    assert.deepEqual(resolveContextPlan('What happened to $AAPL today?'), {
      scope: 'news',
      includeNews: true,
      includeWatchlist: false,
      includePortfolio: false,
      newsSymbols: ['AAPL'],
    });
  });

  test('loads watchlist data for watchlist analysis', () => {
    const plan = resolveContextPlan('Analyze my watchlist');
    assert.equal(plan.scope, 'watchlist');
    assert.equal(plan.includeWatchlist, true);
    assert.equal(plan.includeNews, true);
    assert.equal(plan.includePortfolio, false);
  });

  test('loads portfolio data for portfolio questions', () => {
    const plan = resolveContextPlan('How is my portfolio doing?');
    assert.equal(plan.scope, 'portfolio');
    assert.equal(plan.includePortfolio, true);
    assert.equal(plan.includeWatchlist, false);
  });

  test('off mode always skips context', () => {
    assert.equal(resolveContextPlan('Analyze my portfolio and latest news', 'off').scope, 'none');
  });

  test('on mode loads a full snapshot for ambiguous questions', () => {
    const plan = resolveContextPlan('Give me your thoughts', 'on');
    assert.equal(plan.scope, 'market');
    assert.equal(plan.includePortfolio, true);
    assert.equal(plan.includeWatchlist, true);
    assert.equal(plan.includeNews, true);
  });
});
