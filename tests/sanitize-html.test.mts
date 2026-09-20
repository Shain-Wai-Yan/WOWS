import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeHtml } from '../lib/sanitize-html.ts';

test('removes scripts while preserving allowed article markup', () => {
  const html = sanitizeHtml('<script>alert(1)</script><p class="lede">Safe</p>');
  assert.equal(html, '<p>Safe</p>');
});

test('removes javascript links and preserves safe links with protections', () => {
  const html = sanitizeHtml('<a href="javascript:alert(1)">bad</a><a href="https://example.com">good</a>');
  assert.equal(
    html,
    '<a>bad</a><a href="https://example.com" target="_blank" rel="noopener noreferrer">good</a>',
  );
});

test('drops inline styles without dropping the surrounding content', () => {
  const html = sanitizeHtml('<p style="color: red; background: url(https://evil.test/x)">Text</p>');
  assert.equal(html, '<p>Text</p>');
});

test('removes event handlers and unknown elements', () => {
  const html = sanitizeHtml('<iframe src="https://evil.test"></iframe><span onclick="steal()">Text</span>');
  assert.equal(html, '<span>Text</span>');
});

test('preserves safe article images with bounded attributes', () => {
  const html = sanitizeHtml(
    '<img src="https://res.cloudinary.com/demo/image/upload/sample.jpg" alt="Sample Image" width="600" height="400">',
    { allowImages: true },
  );
  assert.equal(
    html,
    '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="https://res.cloudinary.com/demo/image/upload/sample.jpg" alt="Sample Image" width="600" height="400" />',
  );
});

test('resolves relative Strapi upload paths to the CMS origin', () => {
  const html = sanitizeHtml('<img src="/uploads/chart_123.png" alt="Chart">', { allowImages: true });
  assert.match(html, /src="https:\/\/[^\"]+\/uploads\/chart_123\.png"/);
  assert.match(html, /loading="lazy"/);
  assert.match(html, /decoding="async"/);
  assert.match(html, /referrerpolicy="no-referrer"/);
});

test('disallows malicious image sources and event handlers', () => {
  const html = sanitizeHtml(
    '<img src="javascript:alert(1)" onerror="steal()" alt="xss">',
    { allowImages: true },
  );
  assert.equal(html, '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="xss" />');
});

test('preserves rich article structure without CMS-controlled classes', () => {
  const input =
    '<hr><h2>Heading 2</h2><figure class="image"><img src="https://example.com/pic.jpg" alt="Pic"><figcaption>Caption</figcaption></figure><blockquote>Quote</blockquote>';
  const html = sanitizeHtml(input, { allowImages: true });
  assert.ok(html.includes('<hr />'));
  assert.ok(html.includes('<h2>Heading 2</h2>'));
  assert.ok(html.includes('<figure>'));
  assert.ok(html.includes('<figcaption>Caption</figcaption></figure>'));
  assert.ok(html.includes('<blockquote>Quote</blockquote>'));
});

test('blocks images by default for LLM-generated email content', () => {
  const html = sanitizeHtml('<p>Summary</p><img src="https://tracker.test/pixel?id=123" alt="">');
  assert.equal(html, '<p>Summary</p>');
});

test('removes inline and class-based overlay controls', () => {
  const html = sanitizeHtml(
    '<p class="fixed inset-0 z-50" style="position:fixed;inset:0;z-index:999999">Text</p>',
  );
  assert.equal(html, '<p>Text</p>');
});

test('rejects protocol-relative links', () => {
  const html = sanitizeHtml('<a href="//evil.test/login">continue</a>');
  assert.equal(html, '<a>continue</a>');
});
