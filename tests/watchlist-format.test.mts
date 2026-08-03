/**
 * Target prices and list names come straight from a text input and end up in a
 * heading, a sort key and an arithmetic expression. These pin the cases that
 * would otherwise surface as "NaN% to target" or an untitled group.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_LIST_NAME,
  LIST_NAME_MAX_LENGTH,
  WATCH_NOTE_MAX_LENGTH,
  groupByList,
  normalizeListName,
  normalizeWatchNote,
  parseTargetPrice,
  targetProgress,
} from '../lib/watchlist/format.ts';

describe('parseTargetPrice', () => {
  test('an empty field clears the target rather than erroring', () => {
    assert.deepEqual(parseTargetPrice(''), { value: null });
    assert.deepEqual(parseTargetPrice('   '), { value: null });
    assert.deepEqual(parseTargetPrice(null), { value: null });
    assert.deepEqual(parseTargetPrice(undefined), { value: null });
  });

  test('accepts a sane price', () => {
    assert.deepEqual(parseTargetPrice('250.50'), { value: 250.5 });
    assert.deepEqual(parseTargetPrice(0.01), { value: 0.01 });
  });

  test('rejects zero, negatives and junk', () => {
    assert.equal('error' in parseTargetPrice('0'), true);
    assert.equal('error' in parseTargetPrice('-5'), true);
    assert.equal('error' in parseTargetPrice('abc'), true);
    assert.equal('error' in parseTargetPrice('1e15'), true);
  });
});

describe('targetProgress', () => {
  test('reports the signed distance to the target', () => {
    assert.deepEqual(targetProgress(100, 120), { percent: 20, direction: 'above' });
    assert.deepEqual(targetProgress(100, 80), { percent: -20, direction: 'below' });
    assert.deepEqual(targetProgress(100, 100), { percent: 0, direction: 'at' });
  });

  test('rounds to two places rather than trailing float noise', () => {
    assert.deepEqual(targetProgress(3, 10), { percent: 233.33, direction: 'above' });
  });

  test('a missing or broken quote renders nothing, not NaN', () => {
    assert.equal(targetProgress(null, 100), null);
    assert.equal(targetProgress(100, null), null);
    assert.equal(targetProgress(undefined, undefined), null);
    assert.equal(targetProgress(0, 100), null);
    assert.equal(targetProgress(100, 0), null);
    assert.equal(targetProgress(NaN, 100), null);
    assert.equal(targetProgress(100, NaN), null);
  });
});

describe('normalizeListName', () => {
  test('falls back to the default rather than returning an untitled group', () => {
    assert.equal(normalizeListName(''), DEFAULT_LIST_NAME);
    assert.equal(normalizeListName('   '), DEFAULT_LIST_NAME);
    assert.equal(normalizeListName(undefined), DEFAULT_LIST_NAME);
    assert.equal(normalizeListName(42), DEFAULT_LIST_NAME);
  });

  test('collapses whitespace, because a name is a heading and a label', () => {
    assert.equal(normalizeListName('  Long   term \n holds '), 'Long term holds');
  });

  test('caps the length', () => {
    assert.equal([...normalizeListName('x'.repeat(80))].length, LIST_NAME_MAX_LENGTH);
  });
});

describe('normalizeWatchNote', () => {
  test('empty and non-strings mean no note', () => {
    assert.equal(normalizeWatchNote(''), undefined);
    assert.equal(normalizeWatchNote('  \n '), undefined);
    assert.equal(normalizeWatchNote(null), undefined);
  });

  test('keeps paragraphs but trims padding', () => {
    assert.equal(normalizeWatchNote('  Waiting for Q3.\n\n\n\nThen decide.  '), 'Waiting for Q3.\n\nThen decide.');
  });

  test('caps by code point, so an emoji is never cut in half', () => {
    const note = normalizeWatchNote('🚀'.repeat(WATCH_NOTE_MAX_LENGTH + 50));
    assert.equal([...(note ?? '')].length, WATCH_NOTE_MAX_LENGTH);
    assert.equal(note?.includes('�'), false);
  });
});

describe('groupByList', () => {
  test('puts the default group first and sorts the rest alphabetically', () => {
    const grouped = groupByList([
      { symbol: 'A', listName: 'Speculative' },
      { symbol: 'B' },
      { symbol: 'C', listName: 'Airlines' },
      { symbol: 'D', listName: 'Speculative' },
      { symbol: 'E', listName: DEFAULT_LIST_NAME },
    ]);

    assert.deepEqual(
      grouped.map(([name, items]) => [name, items.length]),
      [[DEFAULT_LIST_NAME, 2], ['Airlines', 1], ['Speculative', 2]],
    );
  });

  test('an untagged item lands in the default group, not a nameless one', () => {
    const grouped = groupByList([{ symbol: 'A' }, { symbol: 'B', listName: '   ' }]);
    assert.equal(grouped.length, 1);
    assert.equal(grouped[0]?.[0], DEFAULT_LIST_NAME);
    assert.equal(grouped[0]?.[1].length, 2);
  });

  test('names that differ only by whitespace are one group, not two', () => {
    const grouped = groupByList([
      { symbol: 'A', listName: 'Long term' },
      { symbol: 'B', listName: '  Long   term  ' },
    ]);
    assert.equal(grouped.length, 1);
    assert.equal(grouped[0]?.[1].length, 2);
  });

  test('an empty watchlist groups into nothing', () => {
    assert.deepEqual(groupByList([]), []);
  });
});
