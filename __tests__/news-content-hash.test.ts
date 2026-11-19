import { expect, it } from 'vitest';
import { newsContentHash } from '../lib/news/content-hash.ts';
import { storedStory } from './fixtures/news-story.ts';
it('ignores collection clocks and unordered content while retaining actual news changes', () => {
  const a = [{ ...storedStory, tickers: ['AAPL', 'MSFT'] }];
  const b = [{ ...storedStory, lastUpdatedAt: Date.now(), tickers: ['MSFT', 'AAPL'] }];
  expect(newsContentHash('latest', a)).toBe(newsContentHash('latest', b));
  expect(newsContentHash('latest', a)).not.toBe(newsContentHash('latest', [{ ...a[0], headline: 'Changed headline' }]));
  expect(newsContentHash('latest', a)).not.toBe(newsContentHash('latest', [{ ...a[0], sources: [{ ...a[0].sources[0], reportedAt: 1 }] }]));
});
it('ignores crypto snapshot clocks but preserves article publication dates', () => {
  const a = { publishedAt: 1, articles: [{ title: 'Bitcoin', publishedAt: 2 }] };
  expect(newsContentHash('crypto', a)).toBe(newsContentHash('crypto', { ...a, publishedAt: 3 }));
  expect(newsContentHash('crypto', a)).not.toBe(newsContentHash('crypto', { ...a, articles: [{ title: 'Bitcoin', publishedAt: 3 }] }));
});
it('ignores an ordering-dependent generated cluster index without ignoring actual content', () => {
  const a = [{ ...storedStory, id: 'story_1700000000000_1_abc123' }];
  const b = [{ ...storedStory, id: 'story_1700000000000_8_abc123' }];
  expect(newsContentHash('latest', a)).toBe(newsContentHash('latest', b));
  expect(newsContentHash('latest', a)).not.toBe(newsContentHash('latest', [{ ...b[0], headline: 'Updated actual news' }]));
});
