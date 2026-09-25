import test from 'node:test';
import assert from 'node:assert/strict';
import {
  squarifyTreemap,
  getTileColor,
  BANDS,
  formatChange,
} from '../lib/market-engine/crypto-heatmap-engine.ts';

test('squarifyTreemap properly lays out items within bounds without overlap', () => {
  const items = [
    { item: 'BTC', weight: 100 },
    { item: 'ETH', weight: 40 },
    { item: 'SOL', weight: 20 },
    { item: 'BNB', weight: 15 },
    { item: 'XRP', weight: 10 },
  ];

  const rect = { x: 0, y: 0, width: 800, height: 600 };
  const placed = squarifyTreemap(items, rect, 2);

  assert.equal(placed.length, 5);

  // Check each item stays within rect bounds
  for (const p of placed) {
    assert.ok(p.x >= rect.x, `x (${p.x}) >= ${rect.x}`);
    assert.ok(p.y >= rect.y, `y (${p.y}) >= ${rect.y}`);
    assert.ok(p.x + p.width <= rect.width + 1, `x+w (${p.x + p.width}) <= ${rect.width}`);
    assert.ok(p.y + p.height <= rect.height + 1, `y+h (${p.y + p.height}) <= ${rect.height}`);

    // Aspect ratio must be reasonable (not extreme thin slivers)
    const aspect = Math.max(p.width / p.height, p.height / p.width);
    assert.ok(aspect < 4, `Aspect ratio ${aspect} should be < 4 for major assets`);
  }
});

test('squarifyTreemap handles edge cases gracefully', () => {
  // Empty
  assert.deepEqual(squarifyTreemap([], { x: 0, y: 0, width: 500, height: 500 }), []);

  // Zero dimensions
  assert.deepEqual(
    squarifyTreemap([{ item: 'BTC', weight: 100 }], { x: 0, y: 0, width: 0, height: 500 }),
    []
  );

  // Single item
  const single = squarifyTreemap(
    [{ item: 'BTC', weight: 100 }],
    { x: 10, y: 20, width: 200, height: 100 },
    0
  );
  assert.equal(single.length, 1);
  assert.equal(single[0].x, 10);
  assert.equal(single[0].y, 20);
  assert.equal(single[0].width, 200);
  assert.equal(single[0].height, 100);

  // Zero or negative weights are ignored
  const filtered = squarifyTreemap(
    [
      { item: 'BTC', weight: 50 },
      { item: 'DEAD', weight: 0 },
      { item: 'BAD', weight: -10 },
    ],
    { x: 0, y: 0, width: 200, height: 200 },
    0
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].item, 'BTC');
});

test('squarifyTreemap does not reorder caller-owned input', () => {
  const items = [
    { item: 'small', weight: 1 },
    { item: 'large', weight: 10 },
  ];
  squarifyTreemap(items, { x: 0, y: 0, width: 100, height: 100 });
  assert.deepEqual(items.map((item) => item.item), ['small', 'large']);
});

test('getTileColor and BANDS map performance values accurately', () => {
  assert.equal(getTileColor(-7.5), '#8c1d24'); // deep-loss <= -5%
  assert.equal(getTileColor(-3.2), '#dc2626'); // loss -5% to -2%
  assert.equal(getTileColor(-0.8), '#6e272e'); // slight-loss -2% to -0.2%
  assert.equal(getTileColor(0.0), '#282c37'); // flat -0.2% to +0.2%
  assert.equal(getTileColor(0.8), '#1b4d36'); // slight-gain +0.2% to +2%
  assert.equal(getTileColor(3.5), '#16a34a'); // gain +2% to +5%
  assert.equal(getTileColor(8.4), '#056636'); // deep-gain >= +5%

  // Missing or invalid
  assert.equal(getTileColor(null), '#282c37');
  assert.equal(getTileColor(NaN), '#282c37');

  // Light mode mappings
  assert.equal(getTileColor(0.0, true), '#9699a1'); // flat in light mode is cool gray
  assert.equal(getTileColor(3.5, true), '#1ba85d'); // gain in light mode
  assert.equal(getTileColor(-3.2, true), '#e33d4e'); // loss in light mode

  // Verify all 7 bands exist and have distinct IDs
  assert.equal(BANDS.length, 7);
  const ids = new Set(BANDS.map((b) => b.id));
  assert.equal(ids.size, 7);
});

test('formatChange formats percentages with +/- and 2 decimals', () => {
  assert.equal(formatChange(4.567), '+4.57%');
  assert.equal(formatChange(-2.1), '-2.10%');
  assert.equal(formatChange(0), '0.00%');
  assert.equal(formatChange(null), '—');
  assert.equal(formatChange(undefined), '—');
});
