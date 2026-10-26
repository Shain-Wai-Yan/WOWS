/** WOWS workspace model. Layout contains data only; panel components live in the registry. */
export const PANEL_CATALOG = [
  { type: "chart", label: "Advanced chart", category: "Trading", description: "Your multi-chart workspace, drawings, studies and replay." },
  { type: "stock-heatmap", label: "Stock heatmap", category: "Markets", description: "Sector treemap with valuation, performance and universe filters." },
  { type: "crypto-heatmap", label: "Crypto heatmap", category: "Markets", description: "Crypto market breadth by category, market cap and volume." },
  { type: "screener", label: "Stock screener", category: "Markets", description: "Technical and fundamental screening, charts and heatmap views." },
  { type: "crypto-screener", label: "Crypto screener", category: "Markets", description: "Rank digital assets by performance, liquidity and valuation." },
  { type: "economy", label: "World map", category: "Macro", description: "A focused sovereign map of growth, inflation, policy rates and debt." },
  { type: "macro-matrix", label: "Macro matrix", category: "Macro", description: "Compare sovereign indicators, policy conditions and seasonality." },
  { type: "economic-calendar", label: "Economic calendar", category: "Macro", description: "Upcoming policy decisions and high-impact economic releases." },
  { type: "yield-curves", label: "Yield curves", category: "Macro", description: "Treasury spreads, curve inversions and sovereign debt yields." },
  { type: "central-banks", label: "Central banks", category: "Macro", description: "Policy rates, decision schedules and FX carry differentials." },
  { type: "commodities", label: "Commodity flows", category: "Macro", description: "Energy, metals and agriculture with supply and demand context." },
  { type: "macro-pulse", label: "Macro conditions", category: "Macro", description: "Reported growth, inflation and rate medians with a sortable sovereign monitor." },
  { type: "crypto-pulse", label: "Crypto market pulse", category: "Markets", description: "Gainers, losers, unusual turnover, volatility and new listings." },
  { type: "watchlist", label: "Watchlist", category: "Research", description: "Select a symbol to update your linked terminal panels." },
  { type: "news", label: "Market news", category: "Research", description: "Headlines for the active symbol and your chart watchlist." },
  { type: "portfolio", label: "Portfolio", category: "Trading", description: "Paper positions, account performance and portfolio tools." },
  { type: "market", label: "Depth & venues", category: "Trading", description: "Order book, liquidity and venue comparisons for the active symbol." },
  { type: "orderbook", label: "Order book", category: "Trading", description: "A focused level-two bid and ask ladder for the linked crypto pair." },
  { type: "depth", label: "Liquidity depth", category: "Trading", description: "Cumulative bid and ask liquidity across the active order book." },
  { type: "technicals", label: "Technical signals", category: "Research", description: "Momentum, trend and oscillator readings for the linked crypto pair." },
  { type: "alerts", label: "Price alerts", category: "Trading", description: "Create and manage an alert for the linked instrument." },
  { type: "tape", label: "Live tape", category: "Trading", description: "Streaming trades and market microstructure tools." },
  { type: "schema", label: "Schema AI", category: "Research", description: "Research assistant with context from the active instrument." },
  { type: "datawindow", label: "Data window", category: "Research", description: "Inspect OHLC values and indicator readings from the chart." },
] as const;

export type WorkspacePanelType = (typeof PANEL_CATALOG)[number]["type"];
export type Placement = "tab" | "left" | "right" | "above" | "below";
export interface WorkspacePane { id: string; type: WorkspacePanelType }
export interface WorkspaceCell { id: string; panes: WorkspacePane[]; active: string; size: number }
export interface WorkspaceColumn { id: string; cells: WorkspaceCell[]; size: number }
export interface PanelLayout { version: 1; columns: WorkspaceColumn[] }
export interface SavedDesk { id: string; name: string; layout: PanelLayout }
export const PANEL_LAYOUT_KEY = "wows:workstation-panels:v1";
export const SAVED_DESKS_KEY = "wows:workstation-desks:v1";
export const MAX_PANES = 32;
export const MAX_COLUMNS = 4;
export const MAX_ROWS = 4;

export function panelDefinition(type: WorkspacePanelType) {
  return PANEL_CATALOG.find((item) => item.type === type)!;
}

function equalize<T extends { size: number }>(items: T[]): T[] {
  const total = items.reduce((sum, item) => sum + item.size, 0);
  return items.map((item) => ({ ...item, size: total > 0 ? item.size / total * 100 : 100 / items.length }));
}

export function normalizePanelLayout(layout: PanelLayout): PanelLayout {
  const columns = layout.columns.map((column) => ({
    ...column,
    cells: equalize(column.cells.filter((cell) => cell.panes.length > 0).map((cell) => ({
      ...cell, active: cell.panes.some((pane) => pane.id === cell.active) ? cell.active : cell.panes[0].id,
    }))),
  })).filter((column) => column.cells.length > 0);
  return { version: 1, columns: equalize(columns) };
}

export function allPanes(layout: PanelLayout): WorkspacePane[] {
  return layout.columns.flatMap((column) => column.cells.flatMap((cell) => cell.panes));
}

export function createDeskPreset(name: "chart" | "markets" | "crypto" | "macro"): PanelLayout {
  const definitions: Record<typeof name, WorkspacePanelType[][][]> = {
    chart: [[["chart"]], [["watchlist", "news"]]],
    markets: [[["chart"]], [["stock-heatmap", "screener"]], [["watchlist", "news", "schema"]]],
    crypto: [[["chart", "screener", "macro-matrix"]], [["stock-heatmap", "crypto-heatmap"]], [["market"]], [["tape"], ["depth"]]],
    macro: [[["economy", "macro-matrix"]], [["economic-calendar", "central-banks"], ["yield-curves", "commodities", "macro-pulse"]]],
  };
  return normalizePanelLayout({ version: 1, columns: definitions[name].map((cells, c) => ({
    id: `${name}:col:${c}`, size: name === "crypto" ? [36, 22, 21, 21][c] : name === "markets" ? [42, 33, 25][c] : c === 0 ? 72 : 28,
    cells: cells.map((types, r) => {
      const panes = types.map((type) => ({ id: `${name}:${type}`, type }));
      return { id: `${name}:cell:${c}:${r}`, panes, active: name === "crypto" && c === 1 ? panes[1].id : panes[0].id, size: name === "crypto" ? 50 : r === 0 ? 60 : 40 };
    }),
  })) });
}

/** The launcher and picker share one ownership rule: reveal an existing instance first. */
export function openWorkspacePanel(layout: PanelLayout, type: WorkspacePanelType, id: string): PanelLayout {
  const existing = allPanes(layout).find((pane) => pane.type === type);
  if (existing) return panelLayoutReducer(layout, { type: "activate", paneId: existing.id });
  const companion = ["watchlist", "news", "schema", "alerts", "portfolio", "datawindow"].includes(type);
  const right = layout.columns.at(-1)!;
  const target = right.cells[0];
  // A single canvas gains one companion column. Subsequent tools reuse that column as tabs.
  const next = panelLayoutReducer(layout, {
    type: "place", pane: { id, type }, cellId: companion ? target.id : layout.columns[0].cells[0].id,
    placement: companion && layout.columns.length === 1 ? "right" : "tab",
    newCellId: `${id}:cell`, newColumnId: `${id}:column`,
  });
  if (companion && layout.columns.length === 1 && next.columns.length === 2) {
    return { ...next, columns: next.columns.map((column) => ({ ...column, size: column.id === `${id}:column` ? 28 : 72 })) };
  }
  return next;
}

/** Treat browser storage and imported layouts as untrusted, including IDs and size values. */
export function parsePanelLayout(value: unknown): PanelLayout | null {
  if (!value || typeof value !== "object") return null;
  const layout = value as PanelLayout;
  if (layout.version !== 1 || !Array.isArray(layout.columns) || !layout.columns.length || layout.columns.length > MAX_COLUMNS) return null;
  const ids = new Set<string>();
  const types = new Set<string>();
  const validId = (id: unknown): id is string => {
    if (typeof id !== "string" || !id.length || id.length > 160 || ids.has(id)) return false;
    ids.add(id); return true;
  };
  const size = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n > 0 && n <= 100;
  for (const col of layout.columns) {
    if (!col || !validId(col.id) || !size(col.size) || !Array.isArray(col.cells) || !col.cells.length || col.cells.length > MAX_ROWS) return null;
    for (const cell of col.cells) {
      if (!cell || !validId(cell.id) || !size(cell.size) || !Array.isArray(cell.panes) || !cell.panes.length || cell.panes.length > MAX_PANES) return null;
      for (const pane of cell.panes) {
        if (!pane || !validId(pane.id) || !PANEL_CATALOG.some((entry) => entry.type === pane.type) || types.has(pane.type)) return null;
        types.add(pane.type);
      }
    }
  }
  if (types.size > MAX_PANES) return null;
  // Rebuild just the known fields; do not retain arbitrary properties from storage.
  return normalizePanelLayout({ version: 1, columns: layout.columns.map((col) => ({
    id: col.id, size: col.size, cells: col.cells.map((cell) => ({
      id: cell.id, size: cell.size, active: cell.active,
      panes: cell.panes.map(({ id, type }) => ({ id, type })),
    })),
  })) });
}

export type PanelLayoutAction =
  | { type: "activate"; paneId: string }
  | { type: "remove"; paneId: string }
  | { type: "replace"; paneId: string; panelType: WorkspacePanelType }
  | { type: "reorder"; paneId: string; direction: -1 | 1 }
  | { type: "balance" }
  | { type: "place"; pane: WorkspacePane; cellId: string; placement: Placement; newCellId: string; newColumnId: string }
  | { type: "resize-columns"; sizes: Record<string, number> }
  | { type: "resize-cells"; columnId: string; sizes: Record<string, number> };

export function panelLayoutReducer(layout: PanelLayout, action: PanelLayoutAction): PanelLayout {
  if (action.type === "activate") {
    if (!layout.columns.some((col) => col.cells.some((cell) => cell.active !== action.paneId && cell.panes.some((pane) => pane.id === action.paneId)))) return layout;
    return { ...layout, columns: layout.columns.map((col) => ({ ...col, cells: col.cells.map((cell) => cell.panes.some((pane) => pane.id === action.paneId) ? { ...cell, active: action.paneId } : cell) })) };
  }
  if (action.type === "balance") {
    if (layout.columns.every((col) => Math.abs(col.size - 100 / layout.columns.length) < .01 && col.cells.every((cell) => Math.abs(cell.size - 100 / col.cells.length) < .01))) return layout;
    return { ...layout, columns: layout.columns.map((col) => ({ ...col, size: 100 / layout.columns.length, cells: col.cells.map((cell) => ({ ...cell, size: 100 / col.cells.length })) })) };
  }
  if (action.type === "reorder") {
    const source = layout.columns.flatMap((col) => col.cells).find((cell) => cell.panes.some((pane) => pane.id === action.paneId));
    const index = source?.panes.findIndex((pane) => pane.id === action.paneId) ?? -1;
    if (!source || index + action.direction < 0 || index + action.direction >= source.panes.length) return layout;
    const panes = [...source.panes];
    [panes[index], panes[index + action.direction]] = [panes[index + action.direction], panes[index]];
    return { ...layout, columns: layout.columns.map((col) => ({ ...col, cells: col.cells.map((cell) => cell.id === source.id ? { ...cell, panes } : cell) })) };
  }
  if (action.type === "remove") {
    if (allPanes(layout).length <= 1) return layout;
    return normalizePanelLayout({ ...layout, columns: layout.columns.map((col) => ({ ...col, cells: col.cells.map((cell) => ({ ...cell, panes: cell.panes.filter((pane) => pane.id !== action.paneId) })) })) });
  }
  if (action.type === "replace") {
    const existing = allPanes(layout).find((pane) => pane.type === action.panelType);
    if (existing) return panelLayoutReducer(layout, { type: "activate", paneId: existing.id });
    return { ...layout, columns: layout.columns.map((col) => ({ ...col, cells: col.cells.map((cell) => ({ ...cell, panes: cell.panes.map((pane) => pane.id === action.paneId ? { ...pane, type: action.panelType } : pane) })) })) };
  }
  if (action.type === "resize-columns" || action.type === "resize-cells") {
    const resize = <T extends { id: string; size: number }>(items: T[]) => {
      // A Group may report its previous registration while a saved desk or
      // undo changes the panel set. Such measurements must not alter this desk.
      const ids = Object.keys(action.sizes);
      if (ids.length !== items.length || !items.every((item) => Object.hasOwn(action.sizes, item.id))) return items;
      const resized = equalize(items.map((item) => {
        const next = action.sizes[item.id];
        return typeof next === "number" && Number.isFinite(next) && next > 0 ? { ...item, size: Math.max(5, Math.min(95, next)) } : item;
      }));
      // The resize library reports applied constraints after layout changes.
      // Feeding equivalent percentages back into defaultSize can form a render loop.
      return resized.some((item, index) => Math.abs(item.size - items[index].size) > 0.01) ? resized : items;
    };
    if (action.type === "resize-columns") {
      const columns = resize(layout.columns);
      return columns === layout.columns ? layout : { ...layout, columns };
    }
    let changed = false;
    const columns = layout.columns.map((col) => {
      if (col.id !== action.columnId) return col;
      const cells = resize(col.cells);
      if (cells === col.cells) return col;
      changed = true;
      return { ...col, cells };
    });
    return changed ? { ...layout, columns } : layout;
  }
  const { pane, cellId, placement } = action;
  const targetCol = layout.columns.find((col) => col.cells.some((cell) => cell.id === cellId));
  const target = targetCol?.cells.find((cell) => cell.id === cellId);
  if (!targetCol || !target) return layout;
  const existing = allPanes(layout).find((item) => item.id === pane.id || item.type === pane.type);
  if (existing && existing.id !== pane.id) return panelLayoutReducer(layout, { type: "activate", paneId: existing.id });
  if (!existing && allPanes(layout).length >= MAX_PANES) return layout;
  if (target.panes.some((item) => item.id === pane.id) && (placement === "tab" || target.panes.length === 1)) return panelLayoutReducer(layout, { type: "activate", paneId: pane.id });
  if ((placement === "left" || placement === "right") && layout.columns.length >= MAX_COLUMNS) return layout;
  if ((placement === "above" || placement === "below") && targetCol.cells.length >= MAX_ROWS) return layout;
  // Remove without pruning: the destination IDs must survive until insertion is complete.
  let columns = layout.columns.map((col) => ({ ...col, cells: col.cells.map((cell) => ({ ...cell, panes: cell.panes.filter((item) => item.id !== pane.id) })) }));
  const newCell: WorkspaceCell = { id: action.newCellId, panes: [pane], active: pane.id, size: target.size / 2 };
  if (placement === "tab") {
    columns = columns.map((col) => ({ ...col, cells: col.cells.map((cell) => cell.id === cellId ? { ...cell, panes: [...cell.panes, pane], active: pane.id } : cell) }));
  } else if (placement === "above" || placement === "below") {
    columns = columns.map((col) => col.id !== targetCol.id ? col : { ...col, cells: col.cells.flatMap((cell) => cell.id !== cellId ? [cell] : placement === "above" ? [newCell, { ...cell, size: cell.size / 2 }] : [{ ...cell, size: cell.size / 2 }, newCell]) });
  } else {
    const newCol: WorkspaceColumn = { id: action.newColumnId, cells: [{ ...newCell, size: 100 }], size: targetCol.size / 2 };
    columns = columns.flatMap((col) => col.id !== targetCol.id ? [col] : placement === "left" ? [newCol, { ...col, size: col.size / 2 }] : [{ ...col, size: col.size / 2 }, newCol]);
  }
  return normalizePanelLayout({ version: 1, columns });
}

/** Small immutable snapshots, never market payloads or chart instances. */
export interface LayoutHistory { past: PanelLayout[]; present: PanelLayout; future: PanelLayout[] }
export type LayoutHistoryAction =
  | { type: "edit" | "sync"; action: PanelLayoutAction }
  | { type: "replace"; layout: PanelLayout }
  | { type: "restore"; layout: PanelLayout }
  | { type: "checkpoint" }
  | { type: "undo" }
  | { type: "redo" };
export const MAX_LAYOUT_HISTORY = 30;
const sameLayout = (a: PanelLayout, b: PanelLayout) => a === b || JSON.stringify(a) === JSON.stringify(b);
export function createLayoutHistory(layout: PanelLayout): LayoutHistory { return { past: [], present: layout, future: [] }; }

export function layoutHistoryReducer(state: LayoutHistory, action: LayoutHistoryAction): LayoutHistory {
  if (action.type === "restore") return createLayoutHistory(action.layout);
  if (action.type === "undo" || action.type === "redo") {
    const source = action.type === "undo" ? state.past : state.future;
    // A separator press without a resize must not consume an undo step.
    let index = source.length - 1;
    while (index >= 0 && sameLayout(source[index], state.present)) index--;
    if (index < 0) return state;
    return action.type === "undo"
      ? { past: source.slice(0, index), present: source[index], future: [...state.future, state.present].slice(-MAX_LAYOUT_HISTORY) }
      : { past: [...state.past, state.present].slice(-MAX_LAYOUT_HISTORY), present: source[index], future: source.slice(0, index) };
  }
  if (action.type === "checkpoint") {
    if (state.past.length && sameLayout(state.past.at(-1)!, state.present)) return state;
    return { ...state, past: [...state.past, state.present].slice(-MAX_LAYOUT_HISTORY), future: [] };
  }
  const present = action.type === "replace" ? action.layout : panelLayoutReducer(state.present, action.action);
  if (sameLayout(present, state.present)) return state;
  if (action.type === "sync") return { ...state, present };
  return { past: [...state.past, state.present].slice(-MAX_LAYOUT_HISTORY), present, future: [] };
}
