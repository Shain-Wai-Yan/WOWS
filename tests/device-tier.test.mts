import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { paneCeilingFor } from '../hooks/useDeviceTier.ts';

describe('multi-chart device ceiling', () => {
  test('allows eight panes on capable Macs when the browser omits deviceMemory', () => {
    assert.equal(paneCeilingFor(8, undefined), 8);
    assert.equal(paneCeilingFor(10, undefined), 8);
  });

  test('remains conservative when both CPU and memory are genuinely limited', () => {
    assert.equal(paneCeilingFor(2, undefined), 1);
    assert.equal(paneCeilingFor(8, 1), 1);
    assert.equal(paneCeilingFor(4, 4), 4);
  });

  test('keeps the six-pane middle tier when Chromium reports mixed capability', () => {
    assert.equal(paneCeilingFor(8, 4), 6);
    assert.equal(paneCeilingFor(4, 8), 6);
    assert.equal(paneCeilingFor(8, 8), 8);
  });
});
