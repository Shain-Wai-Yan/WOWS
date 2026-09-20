import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { paginateBlogPosts } from '../lib/blog-pagination.ts';

describe('blog pagination', () => {
  const posts = Array.from({ length: 14 }, (_, index) => index + 1);

  test('reserves the hero on every page boundary without duplicating a post', () => {
    const first = paginateBlogPosts(posts, 1, 12, false);
    const second = paginateBlogPosts(posts, 2, 12, false);

    assert.equal(first.featured, 1);
    assert.deepEqual(first.items, posts.slice(1, 13));
    assert.equal(second.featured, null);
    assert.deepEqual(second.items, [14]);
    assert.equal(second.totalPages, 2);

    const visible = [first.featured, ...first.items, ...second.items].filter(
      (post): post is number => post !== null,
    );
    assert.deepEqual(visible, posts);
  });

  test('search results use the entire list and do not reserve a hero', () => {
    const first = paginateBlogPosts(posts, 1, 12, true);
    const second = paginateBlogPosts(posts, 2, 12, true);

    assert.equal(first.featured, null);
    assert.deepEqual(first.items, posts.slice(0, 12));
    assert.deepEqual(second.items, posts.slice(12));
  });

  test('clamps a stale page after filtering shortens the result set', () => {
    const result = paginateBlogPosts(posts.slice(0, 3), 9, 12, false);
    assert.equal(result.page, 1);
    assert.equal(result.featured, 1);
    assert.deepEqual(result.items, [2, 3]);
  });
});
