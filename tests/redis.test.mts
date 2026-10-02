/**
 * Tests for Upstash Redis modules:
 * - Fail-open behavior (when Redis is unconfigured/absent)
 * - Live integration tests for Rate Limiting, Alert Symbols, Leaderboard, and AI Cache
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { getRedis } from '../lib/redis/client.ts';
import { isAiRateLimited, isPaperOrderRateLimited } from '../lib/redis/rate-limit.ts';
import { addAlertSymbol, removeAlertSymbol, getAlertSymbols } from '../lib/redis/alert-symbols.ts';
import {
  updateLeaderboardScore,
  getTopLeaderboard,
  getUserRank,
  removeFromLeaderboard,
} from '../lib/redis/leaderboard.ts';
import { getCachedAiResponse, setCachedAiResponse } from '../lib/redis/ai-cache.ts';

describe('Upstash Redis Modules', () => {
  const redis = getRedis();

  test('client handles missing or present environment correctly', () => {
    // If env vars are present, returns client instance. Otherwise null (fail-open).
    if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
      assert.ok(redis !== null, 'Expected active Redis client instance');
    } else {
      assert.equal(redis, null, 'Expected null client when env is unset');
    }
  });

  describe('Rate Limiter', () => {
    test('allows requests within threshold and blocks beyond it', async () => {
      if (!redis) {
        // Fail-open check
        const limited = await isAiRateLimited('test_fail_open_user');
        assert.equal(limited, false);
        return;
      }

      const testUser = `test_rate_user_${Date.now()}`;
      try {
        for (let i = 1; i <= 10; i++) {
          const limited = await isAiRateLimited(testUser);
          assert.equal(limited, false, `Request ${i} should be allowed`);
        }

        const blocked = await isAiRateLimited(testUser);
        assert.equal(blocked, true, 'Request 11 should be blocked (429)');
      } finally {
        await redis.del(`rl:ai:${testUser}`);
      }
    });

    test('paper orders are capped at 30 new submissions per minute', async () => {
      const testUser = `test_paper_rate_user_${Date.now()}`;
      try {
        for (let i = 1; i <= 30; i++) {
          assert.equal(await isPaperOrderRateLimited(testUser), false, `Request ${i} should be allowed`);
        }
        assert.equal(await isPaperOrderRateLimited(testUser), true, 'Request 31 should be blocked');
      } finally {
        if (redis) await redis.del(`rl:paper-order:${testUser}`);
      }
    });
  });

  describe('Alert Symbols Index', () => {
    test('adds, retrieves, and removes symbols from Set', async () => {
      if (!redis) {
        const symbols = await getAlertSymbols();
        assert.deepEqual(symbols, []);
        return;
      }

      const symA = `SYM_A_${Date.now()}`;
      const symB = `SYM_B_${Date.now()}`;

      try {
        await addAlertSymbol(symA);
        await addAlertSymbol(symB);

        let symbols = await getAlertSymbols();
        assert.ok(symbols.includes(symA));
        assert.ok(symbols.includes(symB));

        await removeAlertSymbol(symA);
        symbols = await getAlertSymbols();
        assert.ok(!symbols.includes(symA));
        assert.ok(symbols.includes(symB));
      } finally {
        await removeAlertSymbol(symA);
        await removeAlertSymbol(symB);
      }
    });
  });

  describe('Leaderboard (Sorted Set)', () => {
    test('records scores and calculates accurate descending rankings', async () => {
      if (!redis) {
        const list = await getTopLeaderboard(10);
        assert.deepEqual(list, []);
        return;
      }

      const user1 = `user_1_${Date.now()}`;
      const user2 = `user_2_${Date.now()}`;

      try {
        await updateLeaderboardScore(user1, 10.0);
        await updateLeaderboardScore(user2, 50.0);

        const top = await getTopLeaderboard(10);
        const u2Entry = top.find((e) => e.userId === user2);
        const u1Entry = top.find((e) => e.userId === user1);

        assert.ok(u2Entry && u1Entry);
        assert.equal(u2Entry.score, 50.0);
        assert.equal(u1Entry.score, 10.0);

        const rank2 = await getUserRank(user2);
        const rank1 = await getUserRank(user1);

        assert.ok(rank2 !== null && rank1 !== null && rank2 < rank1);
      } finally {
        await removeFromLeaderboard(user1);
        await removeFromLeaderboard(user2);
      }
    });
  });

  describe('AI Response Cache', () => {
    test('caches and retrieves context-free responses', async () => {
      if (!redis) {
        const cached = await getCachedAiResponse('test-model', 'test question');
        assert.equal(cached, null);
        return;
      }

      const model = 'gemini-2.5-flash-lite';
      const prompt = `Test question ${Date.now()}`;
      const responseText = 'This is a test response that satisfies the minimum length requirement for caching.';

      const initial = await getCachedAiResponse(model, prompt);
      assert.equal(initial, null);

      await setCachedAiResponse(model, prompt, responseText);

      const hit = await getCachedAiResponse(model, prompt);
      assert.equal(hit, responseText);
    });
  });
});
