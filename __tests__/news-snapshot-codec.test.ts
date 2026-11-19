import { expect, it } from 'vitest';
import { gzipSync } from 'node:zlib';
import { encodeNewsPayload, decodeNewsPayload } from '../lib/news/snapshot-codec.ts';
import { parseStoredStories } from '../lib/news/snapshot.ts';
import { storedStory } from './fixtures/news-story.ts';
it('reads legacy and compressed content without changing public data', () => {
  const stories = Array.from({ length: 40 }, (_, i) => ({ ...storedStory, id: 'story-' + i }));
  const legacy = encodeNewsPayload(stories, false);
  const compressed = encodeNewsPayload(stories, true);
  expect(compressed).toMatch(/^wows:gzip:v1:/);
  expect(compressed.length).toBeLessThan(legacy.length / 2);
  expect(JSON.parse(decodeNewsPayload(compressed))).toEqual(stories);
  expect(parseStoredStories(compressed)).toEqual(parseStoredStories(legacy));
});
it('rejects corruption and decompression bombs before parsing', () => {
  expect(() => decodeNewsPayload('wows:gzip:v1:not-valid!')).toThrow();
  expect(() => decodeNewsPayload('wows:gzip:v1:' + gzipSync('x'.repeat(3 * 1024 * 1024)).toString('base64'))).toThrow();
  expect(() => encodeNewsPayload('x'.repeat(3 * 1024 * 1024), true)).toThrow();
});
