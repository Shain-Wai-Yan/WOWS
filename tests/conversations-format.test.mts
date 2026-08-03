/**
 * Titles are the only thing a user sees of a saved conversation before opening
 * it, and bounding is the only thing standing between a long chat and a
 * document Mongo refuses to write. Both are pure, so both are pinned here.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  boundMessages,
  deriveTitle,
  MAX_STORED_MESSAGES,
  TITLE_MAX_LENGTH,
  type StoredMessage,
} from '../lib/conversations/format.ts';

describe('deriveTitle', () => {
  test('uses a short question as-is', () => {
    assert.equal(deriveTitle('How concentrated am I?'), 'How concentrated am I?');
  });

  test('collapses newlines and runs of whitespace', () => {
    assert.equal(deriveTitle('  What is\n\n   a P/E ratio?  '), 'What is a P/E ratio?');
  });

  test('empty, whitespace and non-strings fall back', () => {
    assert.equal(deriveTitle(''), 'New conversation');
    assert.equal(deriveTitle('   \n  '), 'New conversation');
    assert.equal(deriveTitle(undefined), 'New conversation');
    assert.equal(deriveTitle(null), 'New conversation');
  });

  test('truncates on a word boundary and marks the cut', () => {
    const source = 'Explain the difference between a limit order and a stop order in plain English please';
    const title = deriveTitle(source);

    assert.equal(title.endsWith('…'), true);
    assert.equal([...title].length <= TITLE_MAX_LENGTH + 1, true);
    // The boundary held: what survives is a whole-word prefix of the source,
    // so the title breaks after "stop" rather than inside "order".
    const body = title.slice(0, -1);
    assert.equal(source.startsWith(`${body} `), true);
    assert.equal(title, 'Explain the difference between a limit order and a stop…');
  });

  test('a single unbroken token is cut mid-word rather than emptied', () => {
    const title = deriveTitle('x'.repeat(200));
    assert.equal([...title].length, TITLE_MAX_LENGTH + 1); // + the ellipsis
    assert.equal(title.endsWith('…'), true);
  });

  test('never leaves a dangling space before the ellipsis', () => {
    assert.equal(/ …$/.test(deriveTitle(`${'word '.repeat(30)}`)), false);
  });

  test('truncation does not split an emoji', () => {
    const title = deriveTitle('🚀'.repeat(200));
    assert.equal(title.includes('�'), false);
  });
});

describe('boundMessages', () => {
  const msg = (i: number): StoredMessage => ({ role: 'user', content: `message ${i}` });

  test('passes a short conversation through unchanged', () => {
    const input = [msg(1), msg(2)];
    assert.deepEqual(boundMessages(input), input);
  });

  test('keeps the tail, not the head, when over the cap', () => {
    const input = Array.from({ length: MAX_STORED_MESSAGES + 10 }, (_, i) => msg(i));
    const out = boundMessages(input);
    assert.equal(out.length, MAX_STORED_MESSAGES);
    assert.equal(out[0]?.content, 'message 10');
    assert.equal(out[out.length - 1]?.content, `message ${MAX_STORED_MESSAGES + 9}`);
  });

  test('drops empty turns, which is what a failed request leaves behind', () => {
    const out = boundMessages([
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: '' },
      { role: 'assistant', content: '   ' },
    ]);
    assert.equal(out.length, 1);
    assert.equal(out[0]?.content, 'hello');
  });

  test('truncates an oversized reasoning trace and marks it', () => {
    const out = boundMessages(
      [{ role: 'assistant', content: 'answer', thought: 't'.repeat(50) }],
      { maxThought: 10 },
    );
    assert.equal(out[0]?.thought, `${'t'.repeat(10)}…`);
  });

  test('an absent or blank thought stays absent rather than becoming ""', () => {
    const [none, blank] = boundMessages([
      { role: 'assistant', content: 'a' },
      { role: 'assistant', content: 'b', thought: '   ' },
    ]);
    assert.equal('thought' in (none ?? {}), false);
    assert.equal('thought' in (blank ?? {}), false);
  });

  test('carries nothing but role, content and thought — no client-only fields', () => {
    const out = boundMessages([
      { role: 'assistant', content: 'a', isStreaming: true, id: '123' } as unknown as StoredMessage,
    ]);
    assert.deepEqual(Object.keys(out[0] ?? {}), ['role', 'content']);
  });
});
