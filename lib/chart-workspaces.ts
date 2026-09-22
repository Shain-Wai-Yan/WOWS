export interface WorkspacePaneState {
  index: number;
  symbol: string;
  interval: string;
  chartState: Record<string, unknown>;
}

export interface ChartWorkspaceState {
  layoutId: string;
  activePane: number;
  chartStyle: number;
  syncRanges: boolean;
  panes: WorkspacePaneState[];
}

export interface ChartWorkspace {
  id: string;
  name: string;
  revision: number;
  schemaVersion: 1;
  state: ChartWorkspaceState;
  createdAt: string;
  updatedAt: string;
}

export const MAX_WORKSPACE_PANES = 8;
export const MAX_WORKSPACE_BYTES = 8_000_000;

export function validateChartWorkspaceState(value: unknown): value is ChartWorkspaceState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<ChartWorkspaceState>;
  if (
    typeof state.layoutId !== 'string'
    || state.layoutId.length === 0
    || state.layoutId.length > 40
    || !Number.isInteger(state.activePane)
    || (state.activePane ?? -1) < 0
    || typeof state.chartStyle !== 'number'
    || !Number.isInteger(state.chartStyle)
    || typeof state.syncRanges !== 'boolean'
    || !Array.isArray(state.panes)
    || state.panes.length < 1
    || state.panes.length > MAX_WORKSPACE_PANES
  ) return false;

  const indexes = new Set<number>();
  for (const pane of state.panes) {
    if (
      !pane
      || typeof pane !== 'object'
      || !Number.isInteger(pane.index)
      || pane.index < 0
      || pane.index >= MAX_WORKSPACE_PANES
      || indexes.has(pane.index)
      || typeof pane.symbol !== 'string'
      || pane.symbol.length < 1
      || pane.symbol.length > 80
      || typeof pane.interval !== 'string'
      || pane.interval.length < 1
      || pane.interval.length > 20
      || !pane.chartState
      || typeof pane.chartState !== 'object'
      || Array.isArray(pane.chartState)
    ) return false;
    indexes.add(pane.index);
  }
  if ((state.activePane ?? 0) >= MAX_WORKSPACE_PANES || !indexes.has(state.activePane!)) return false;
  try { return JSON.stringify(value).length <= MAX_WORKSPACE_BYTES; }
  catch { return false; }
}
