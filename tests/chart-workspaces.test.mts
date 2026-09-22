import assert from 'node:assert/strict';
import test from 'node:test';
import { validateChartWorkspaceState } from '../lib/chart-workspaces.ts';

const pane = (index = 0) => ({
  index,
  symbol: 'NVDA',
  interval: 'D',
  chartState: { charts: [{ panes: [] }] },
});

test('accepts a complete workspace with up to eight unique panes', () => {
  assert.equal(validateChartWorkspaceState({
    layoutId: 'grid-8',
    activePane: 7,
    chartStyle: 1,
    syncRanges: true,
    panes: Array.from({ length: 8 }, (_, index) => pane(index)),
  }), true);
});

test('rejects empty, duplicate, and out-of-range pane definitions', () => {
  const base = { layoutId: '2', activePane: 0, chartStyle: 1, syncRanges: true };
  assert.equal(validateChartWorkspaceState({ ...base, panes: [] }), false);
  assert.equal(validateChartWorkspaceState({ ...base, panes: [pane(0), pane(0)] }), false);
  assert.equal(validateChartWorkspaceState({ ...base, panes: [pane(8)] }), false);
});

test('rejects malformed pane payloads and invalid active pane values', () => {
  const base = { layoutId: '1', chartStyle: 1, syncRanges: false, panes: [pane()] };
  assert.equal(validateChartWorkspaceState({ ...base, activePane: -1 }), false);
  assert.equal(validateChartWorkspaceState({ ...base, activePane: 8 }), false);
  assert.equal(validateChartWorkspaceState({ ...base, activePane: 1 }), false);
  assert.equal(validateChartWorkspaceState({ ...base, activePane: 0, panes: [{ ...pane(), symbol: '' }] }), false);
  assert.equal(validateChartWorkspaceState({ ...base, activePane: 0, panes: [{ ...pane(), chartState: [] }] }), false);
});
