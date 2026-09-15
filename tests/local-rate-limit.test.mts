import assert from 'node:assert/strict';
import test from 'node:test';
import { LocalRateLimiter } from '../lib/redis/local-rate-limit.ts';

test('local fallback bounds memory without evicting active limits', () => {
  const limiter = new LocalRateLimiter(3, 60_000);
  assert.equal(limiter.isLimited('a', 2, 0), false);
  assert.equal(limiter.isLimited('a', 2, 1), false);
  assert.equal(limiter.isLimited('a', 2, 2), true);
  limiter.isLimited('b', 2, 2);
  limiter.isLimited('c', 2, 2);
  for (let i = 0; i < 100; i++) assert.equal(limiter.isLimited(`new-${i}`, 2, 3), true);
  assert.equal(limiter.size, 3);
  assert.equal(limiter.isLimited('a', 2, 4), true);
  assert.equal(limiter.isLimited('new-user', 2, 60_003), false);
  assert.equal(limiter.size, 1);
});

test('a user window expires rather than sliding on each request', () => {
  const limiter = new LocalRateLimiter(10, 60_000);
  assert.equal(limiter.isLimited('a', 1, 0), false);
  assert.equal(limiter.isLimited('a', 1, 59_999), true);
  assert.equal(limiter.isLimited('a', 1, 60_000), false);
});
