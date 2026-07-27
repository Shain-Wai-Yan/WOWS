/**
 * Tests for the client poller's scheduling rules.
 *
 * These endpoints sit on free-tier upstreams, and the crypto overview costs ten
 * requests per poll, so "should this poll happen" is a quota decision rather than
 * a cosmetic one. Extracted from the hook so it can be checked without a renderer.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { shouldPoll, DEFAULT_REFRESH_FLOOR_MS } from '../lib/poll-schedule.ts';

const NOW = 1_800_000_000_000;

describe('shouldPoll', () => {
  test('allows a scheduled poll on a visible tab', () => {
    assert.equal(
      shouldPoll({ hidden: false, lastPollAt: 0, now: NOW, fromVisibility: false }),
      true,
    );
  });

  test('blocks every poll while the tab is hidden', () => {
    for (const fromVisibility of [true, false]) {
      assert.equal(
        shouldPoll({ hidden: true, lastPollAt: 0, now: NOW, fromVisibility }),
        false,
        'a backgrounded tab must not spend upstream quota',
      );
    }
  });

  test('never throttles a scheduled poll', () => {
    // The floor exists to damp tab-flipping. Applying it here would gate the
    // interval on a second, unrelated constant — so an interval shorter than the
    // floor would silently stop polling altogether.
    assert.equal(
      shouldPoll({ hidden: false, lastPollAt: NOW - 1, now: NOW, fromVisibility: false }),
      true,
      'a scheduled poll one millisecond after the last must still fire',
    );
  });

  test('throttles a refocus poll inside the floor', () => {
    assert.equal(
      shouldPoll({
        hidden: false,
        lastPollAt: NOW - (DEFAULT_REFRESH_FLOOR_MS - 1_000),
        now: NOW,
        fromVisibility: true,
      }),
      false,
      'flipping between tabs must not turn into a request burst',
    );
  });

  test('allows a refocus poll once the floor has passed', () => {
    assert.equal(
      shouldPoll({
        hidden: false,
        lastPollAt: NOW - (DEFAULT_REFRESH_FLOOR_MS + 1),
        now: NOW,
        fromVisibility: true,
      }),
      true,
      'returning after a while should refresh rather than show stale figures',
    );
  });

  test('allows the first refocus poll when nothing has been fetched yet', () => {
    assert.equal(
      shouldPoll({ hidden: false, lastPollAt: 0, now: NOW, fromVisibility: true }),
      true,
    );
  });

  test('honours a custom floor', () => {
    const base = { hidden: false, lastPollAt: NOW - 5_000, now: NOW, fromVisibility: true };
    assert.equal(shouldPoll({ ...base, refreshFloorMs: 10_000 }), false);
    assert.equal(shouldPoll({ ...base, refreshFloorMs: 1_000 }), true);
  });

  test('a zero floor permits every refocus poll', () => {
    assert.equal(
      shouldPoll({ hidden: false, lastPollAt: NOW, now: NOW, fromVisibility: true, refreshFloorMs: 0 }),
      true,
    );
  });

  test('hidden takes precedence over an elapsed floor', () => {
    assert.equal(
      shouldPoll({
        hidden: true,
        lastPollAt: NOW - 10 * DEFAULT_REFRESH_FLOOR_MS,
        now: NOW,
        fromVisibility: true,
      }),
      false,
      'no amount of elapsed time justifies polling a hidden tab',
    );
  });
});
