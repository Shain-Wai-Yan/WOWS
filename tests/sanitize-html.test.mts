import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeHtml } from '../lib/sanitize-html.ts';

test('removes scripts while preserving allowed article markup', () => {
  const html = sanitizeHtml('<script>alert(1)</script><p class="lede">Safe</p>');
  assert.equal(html, '<p class="lede">Safe</p>');
});

test('removes javascript links and preserves safe links with protections', () => {
  const html = sanitizeHtml('<a href="javascript:alert(1)">bad</a><a href="https://example.com">good</a>');
  assert.equal(
    html,
    '<a>bad</a><a href="https://example.com" target="_blank" rel="noopener noreferrer">good</a>',
  );
});

test('drops dangerous style values without dropping the surrounding content', () => {
  const html = sanitizeHtml('<p style="color: red; background: url(https://evil.test/x)">Text</p>');
  assert.equal(html, '<p>Text</p>');
});

test('removes event handlers and unknown elements', () => {
  const html = sanitizeHtml('<iframe src="https://evil.test"></iframe><span onclick="steal()">Text</span>');
  assert.equal(html, '<span>Text</span>');
});
