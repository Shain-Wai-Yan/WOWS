"use client";

import React, { Fragment, useCallback, useEffect, useImperativeHandle, useReducer, useRef, useState } from "react";
import { DndContext, DragOverlay, KeyboardSensor, MeasuringStrategy, PointerSensor, pointerWithin, rectIntersection, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from "@dnd-kit/core";
import { Panel, Separator } from "react-resizable-panels";
import { ArrowLeft, Check, ChevronDown, Download, GripVertical, LayoutGrid, Maximize2, Minimize2, Plus, RotateCcw, Save, Search, Settings2, Sun, Moon, Trash2, Undo2, Redo2, LockKeyhole, Columns2, Upload, X } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { allPanes, createDeskPreset, openWorkspacePanel, MAX_COLUMNS, MAX_ROWS, PANEL_CATALOG, PANEL_LAYOUT_KEY, panelDefinition, createLayoutHistory, layoutHistoryReducer, parsePanelLayout, SAVED_DESKS_KEY, type PanelLayout, type PanelLayoutAction, type Placement, type SavedDesk, type WorkspaceCell, type WorkspacePane, type WorkspacePanelType } from "@/lib/workstation/panel-layout";

import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import WorkspacePanelMenu from "./WorkspacePanelMenu";
import WorkspaceDeskPreview from "./WorkspaceDeskPreview";
import WorkspacePanelGroup from "./WorkspacePanelGroup";
import WorkspaceStylePicker from "./WorkspaceStylePicker";

import { useTheme } from "next-themes";
import useResolvedTheme from "@/hooks/useResolvedTheme";
import WorkspacePanelIcon from "./WorkspacePanelIcon";
import { WorkspaceMacroProvider } from "./WorkstationMacroPanel";
import styles from "./WorkstationPanels.module.css";

const WorkspaceCommandPalette = dynamic(() => import("./WorkspaceCommandPalette"), { ssr: false });
const PREFERENCES_KEY = "wows:workstation-preferences:v1";

export interface WorkstationPanelBoardHandle {
  openPanel: (type: WorkspacePanelType) => void;
  togglePanel: (type: WorkspacePanelType, open?: boolean) => void;
}

type PickerTarget = { paneId?: string; cellId: string; placement: Placement };
const button = "inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-text-secondary hover:bg-surface-3 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-30 disabled:pointer-events-none";
const iconButton = `${button} !w-6 !h-6 !px-0`;
const detectPanelDrop: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

class PanelErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  render() {
    return this.state.error ? <div role="alert" className="grid h-full place-content-center gap-3 p-5 text-center text-xs text-text-muted">This panel could not be displayed.<button type="button" className={button} onClick={() => this.setState({ error: false })}>Retry panel</button></div> : this.props.children;
  }
}

export default function WorkstationPanelBoard({ renderPanel, activeSymbol, controls, orderTicket, ref, onPanelsChange, onPresetApply }: {
  renderPanel: (type: WorkspacePanelType, openChart: () => void, closePanel: () => void) => React.ReactNode;
  ref?: React.Ref<WorkstationPanelBoardHandle>;
  onPanelsChange?: (types: WorkspacePanelType[]) => void;
  onPresetApply?: (preset: "chart" | "markets" | "crypto" | "macro") => void;
  activeSymbol: string;
  controls?: React.ReactNode;
  orderTicket?: React.ReactNode;
}) {
  const { setTheme } = useTheme();
  const theme = useResolvedTheme();
  const [history, send] = useReducer(layoutHistoryReducer, undefined, () => createLayoutHistory(createDeskPreset("chart")));
  const layout = history.present;
  const [locked, setLocked] = useState(false);
  const [compact, setCompact] = useState(true);
  const [commandsOpen, setCommandsOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);
  const [layoutEpoch, setLayoutEpoch] = useState(0);
  const [saved, setSaved] = useState<SavedDesk[]>([]);
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [deskDialog, setDeskDialog] = useState(false);
  const [name, setName] = useState("");
  const [dragged, setDragged] = useState<WorkspacePane | null>(null);
  const [focusedCell, setFocusedCell] = useState<string | null>(null);
  const [focusBounds, setFocusBounds] = useState<React.CSSProperties>({});
  const [storageFailed, setStorageFailed] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor));
  const panes = allPanes(layout);
  const selectedCell = layout.columns.flatMap((col) => col.cells).find((cell) => cell.id === selectedCellId) ?? layout.columns[0].cells[0];
  const panelSignature = panes.map((pane) => pane.type).sort().join(",");
  const macroVisible = layout.columns.some((col) => col.cells.some((cell) => (!focusedCell || cell.id === focusedCell) && panelDefinition(cell.panes.find((pane) => pane.id === cell.active)!.type).category === "Macro"));
  useEffect(() => { if (ready) onPanelsChange?.(panelSignature.split(",") as WorkspacePanelType[]); }, [ready, panelSignature, onPanelsChange]);
  useEffect(() => { if (focusedCell && !layout.columns.some((col) => col.cells.some((cell) => cell.id === focusedCell))) setFocusedCell(null); }, [focusedCell, layout]);
  const pickerCell = layout.columns.flatMap((col) => col.cells).find((cell) => cell.id === picker?.cellId);
  const pickerPanel = pickerCell?.panes.find((pane) => pane.id === pickerCell.active);
  const pickerRows = layout.columns.find((col) => col.cells.some((cell) => cell.id === picker?.cellId))?.cells.length ?? 0;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PANEL_LAYOUT_KEY);
      const restored = raw ? parsePanelLayout(JSON.parse(raw)) : null;
      if (restored) send({ type: "restore", layout: restored });
      const preferences = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || "{}");
      if (typeof preferences?.locked === "boolean") setLocked(preferences.locked);
      if (typeof preferences?.compact === "boolean") setCompact(preferences.compact);
      const desks: unknown = JSON.parse(localStorage.getItem(SAVED_DESKS_KEY) || "[]");
      if (Array.isArray(desks)) setSaved(desks.slice(0, 20).flatMap((item) => {
        if (!item || typeof item.id !== "string" || typeof item.name !== "string") return [];
        const parsed = parsePanelLayout(item.layout);
        return parsed ? [{ id: item.id.slice(0, 160), name: item.name.slice(0, 60), layout: parsed }] : [];
      }));
    } catch { /* A corrupt or unavailable browser store must not block the terminal. */ }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const save = () => {
      try { localStorage.setItem(PANEL_LAYOUT_KEY, JSON.stringify(layout)); setStorageFailed(false); }
      catch { setStorageFailed(true); }
    };
    const timer = window.setTimeout(save, 250);
    window.addEventListener("pagehide", save);
    return () => { window.clearTimeout(timer); window.removeEventListener("pagehide", save); };
  }, [layout, ready]);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ locked, compact })); } catch { /* Layout export stays available. */ }
  }, [locked, compact, ready]);

  useEffect(() => {
    if (!focusedCell) return;
    const update = () => {
      const bounds = boardRef.current?.getBoundingClientRect();
      if (bounds) setFocusBounds({ position: "fixed", left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height, zIndex: 45 });
    };
    update();
    const observer = new ResizeObserver(update);
    if (boardRef.current) observer.observe(boardRef.current);
    window.addEventListener("resize", update);
    return () => { observer.disconnect(); window.removeEventListener("resize", update); };
  }, [focusedCell]);

  const restoreHistory = useCallback((direction: "undo" | "redo") => {
    send({ type: direction });
    setFocusedCell(null);
    setLayoutEpoch((epoch) => epoch + 1);
  }, []);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key === "Escape" && !target?.closest('[role="dialog"], [role="menu"]')) setFocusedCell(null);
      if (event.repeat || target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]')) return;
      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        if (event.code === "KeyK" || event.key.toLowerCase() === "k") { event.preventDefault(); setCommandsOpen(true); }
        if ((event.code === "KeyP" || event.key.toLowerCase() === "p") && !locked) {
          event.preventDefault(); setSearch(""); setCategory("All"); setPicker({ cellId: selectedCell.id, placement: "tab" });
        }
        if ((event.code === "KeyZ" || event.key.toLowerCase() === "z") && !locked) { event.preventDefault(); restoreHistory(event.shiftKey ? "redo" : "undo"); }
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [selectedCell.id, locked, restoreHistory]);

  const dispatch = useCallback((action: PanelLayoutAction) => { send({ type: "sync", action }); }, []);
  const change = (action: PanelLayoutAction) => { if (!locked) send({ type: "edit", action }); };
  const apply = (next: PanelLayout) => {
    setLocked(false); setFocusedCell(null); setLayoutEpoch((epoch) => epoch + 1);
    send({ type: "replace", layout: structuredClone(next) });
  };
  const checkpoint = () => { if (!locked) send({ type: "checkpoint" }); };
  const showPicker = (target: PickerTarget) => { if (locked) { toast.info("Unlock the layout to add or replace panels."); return; } setSearch(""); setCategory("All"); setPicker(target); };
  const place = (pane: WorkspacePane, cellId: string, placement: Placement) => {
    change({ type: "place", pane, cellId, placement, newCellId: crypto.randomUUID(), newColumnId: crypto.randomUUID() });
  };
  const selectPanel = (type: WorkspacePanelType) => {
    if (!picker) return;
    const existing = panes.find((pane) => pane.type === type);
    if (existing) {
      dispatch({ type: "activate", paneId: existing.id }); setFocusedCell(null);
      toast.info(`${panelDefinition(type).label} is already on your desk.`);
    } else if (picker.paneId) change({ type: "replace", paneId: picker.paneId, panelType: type });
    else {
      if ((picker.placement === "above" || picker.placement === "below") && pickerRows >= MAX_ROWS) { toast.info("This column already has four rows. Add a tab or a column instead."); return; }
      place({ id: crypto.randomUUID(), type }, picker.cellId, picker.placement);
    }
    setPicker(null);
  };
  const revealPanel = (type: WorkspacePanelType) => {
    setFocusedCell(null);
    const existing = panes.find((pane) => pane.type === type);
    if (existing) dispatch({ type: "activate", paneId: existing.id });
    else if (locked) toast.info("Unlock the layout to add tools. Your existing tools are still available.");
    else send({ type: "replace", layout: openWorkspacePanel(layout, type, crypto.randomUUID()) });
  };
  useImperativeHandle(ref, () => ({
    openPanel: revealPanel,
    togglePanel: (type, open) => {
      const pane = panes.find((pane) => pane.type === type);
      if ((open === false || open === undefined) && pane) change({ type: "remove", paneId: pane.id });
      else if (open !== false) revealPanel(type);
    },
  }));
  const openChart = () => {
    const existing = panes.find((pane) => pane.type === "chart");
    setFocusedCell(null);
    if (existing) dispatch({ type: "activate", paneId: existing.id });
    else if (locked) toast.info("Unlock the layout to add the chart. Linked tools still follow your selected symbol.");
    else place({ id: crypto.randomUUID(), type: "chart" }, layout.columns[0].cells[0].id, "tab");
  };
  const persistDesks = (next: SavedDesk[]) => {
    try { localStorage.setItem(SAVED_DESKS_KEY, JSON.stringify(next)); setSaved(next); return true; }
    catch { toast.error("Browser storage is unavailable. Export your desk to keep a copy."); return false; }
  };
  const saveDesk = () => {
    const clean = name.trim().slice(0, 60);
    if (!clean) return;
    const existing = saved.find((desk) => desk.name === clean);
    if (!existing && saved.length >= 20) { toast.error("You can save up to 20 desks. Remove one to save another."); return; }
    const entry = { id: existing?.id ?? crypto.randomUUID(), name: clean, layout: structuredClone(layout) };
    const next = existing ? saved.map((desk) => desk.id === existing.id ? entry : desk) : [...saved, entry];
    if (persistDesks(next)) { toast.success(`Saved ${clean} on this device.`); setName(""); }
  };
  const handleDragEnd = (event: DragEndEvent) => {
    setDragged(null);
    const pane = panes.find((item) => item.id === event.active.id);
    const target = event.over?.data.current;
    if (!locked && pane && target?.cellId && target?.placement) place(pane, target.cellId as string, target.placement as Placement);
  };

  return <WorkspaceMacroProvider enabled={ready && macroVisible}><div className="flex h-full min-h-0 min-w-0 flex-1"><div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-surface-0" aria-label="Customizable terminal workspace">
    <div className="flex h-10 shrink-0 items-center gap-1 border-b border-[var(--neu-rim-dark)] bg-surface-1 px-2">
      <Link href="/dashboard" aria-label="Back to dashboard" className={iconButton}><ArrowLeft className="h-3.5 w-3.5" /></Link>
      <span className="mr-1 hidden text-[10px] font-bold tracking-[.16em] text-text-muted xl:inline">WORKSPACE</span>
      <button type="button" className={button} onClick={() => setDeskDialog(true)} title="Presets and saved desks"><LayoutGrid className="h-3.5 w-3.5 text-blue-500" />Desks<ChevronDown className="h-3 w-3" /></button>
      <button type="button" className={`${button} bg-blue-500/10 text-blue-500`} disabled={locked} onClick={() => showPicker({ cellId: selectedCell.id, placement: "tab" })} title="Add a panel (Alt+P)"><Plus className="h-3.5 w-3.5" />Add panel</button>
      <button type="button" className={iconButton} onClick={() => restoreHistory("undo")} disabled={locked || !history.past.length} title="Undo layout change (Alt+Z)" aria-label="Undo layout change"><Undo2 className="h-3.5 w-3.5" /></button>
      <button type="button" className={iconButton} onClick={() => restoreHistory("redo")} disabled={locked || !history.future.length} title="Redo layout change (Alt+Shift+Z)" aria-label="Redo layout change"><Redo2 className="h-3.5 w-3.5" /></button>
      <span className="mx-1 hidden h-4 w-px bg-[var(--neu-rim-dark)] xl:block" />
      <span className="hidden truncate font-mono text-[10px] text-text-muted xl:inline" title="Linked panels follow this symbol">{activeSymbol} <span className="text-blue-500">LINKED</span></span>
      <div className="ml-auto flex items-center gap-1">
        <WorkspaceStylePicker />
        <button type="button" className={button} onClick={() => setCommandsOpen(true)} title="Workspace commands (Alt+K)" aria-label="Search workspace commands"><Search className="h-3.5 w-3.5" /><span className="hidden 2xl:inline text-text-muted">Find a tool</span><kbd className="hidden 2xl:inline text-[9px] text-text-muted">Alt K</kbd></button>
        <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className={iconButton} title="Workspace preferences" aria-label="Workspace preferences">{locked ? <LockKeyhole className="h-3.5 w-3.5 text-blue-500" /> : <Settings2 className="h-3.5 w-3.5" />}</button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="text-[10px] text-text-muted">Workspace preferences</DropdownMenuLabel>
          <DropdownMenuCheckboxItem checked={locked} onCheckedChange={setLocked} className="text-xs">Lock layout</DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={compact} onCheckedChange={setCompact} className="text-xs">Compact panel headers</DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={locked} className="text-xs" onSelect={() => { change({ type: "balance" }); setLayoutEpoch((epoch) => epoch + 1); }}><Columns2 className="h-3.5 w-3.5" />Balance panel sizes</DropdownMenuItem>
          <DropdownMenuItem className="text-xs" onSelect={() => setDeskDialog(true)}><Save className="h-3.5 w-3.5" />Manage saved desks…</DropdownMenuItem>
        </DropdownMenuContent></DropdownMenu>
        {controls}<button type="button" className={iconButton} onClick={() => setDeskDialog(true)} title={storageFailed ? "Layout is not saved. Export a copy." : "Manage desks. Layout auto-saves on this device."} aria-label="Manage saved desks"><Save className={`h-3.5 w-3.5 ${storageFailed ? "text-amber-500" : "text-text-muted"}`} /></button></div>
    </div>

    <DndContext id="workspace-panels" sensors={sensors} collisionDetection={detectPanelDrop} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }} autoScroll={false} onDragStart={(event) => setDragged(panes.find((pane) => pane.id === event.active.id) ?? null)} onDragCancel={() => setDragged(null)} onDragEnd={handleDragEnd}>
      <div ref={boardRef} className="relative min-h-0 min-w-0 flex-1 p-1" data-workspace-board>
        {!ready ? <div role="status" className="grid h-full place-items-center text-xs text-text-muted">Restoring workspace…</div> : <WorkspacePanelGroup revision={layoutEpoch} sizes={Object.fromEntries(layout.columns.map((col) => [col.id, col.size]))} disabled={locked} orientation="horizontal" id="workspace-columns" className="h-full min-h-0" onLayoutChanged={(sizes) => dispatch({ type: "resize-columns", sizes })}>
          {layout.columns.map((column, index) => <Fragment key={column.id}>
            {index > 0 && <WorkspaceSeparator vertical locked={locked} onCheckpoint={checkpoint} />}
            <Panel id={column.id} defaultSize={`${column.size}%`} minSize={160} className="min-h-0 min-w-0">
              <WorkspacePanelGroup revision={layoutEpoch} sizes={Object.fromEntries(column.cells.map((cell) => [cell.id, cell.size]))} disabled={locked} orientation="vertical" id={column.id} className="h-full min-h-0" onLayoutChanged={(sizes) => dispatch({ type: "resize-cells", columnId: column.id, sizes })}>
                {column.cells.map((cell, row) => <Fragment key={cell.id}>
                  {row > 0 && <WorkspaceSeparator locked={locked} onCheckpoint={checkpoint} />}
                  <Panel id={cell.id} defaultSize={`${cell.size}%`} minSize={100} className="min-h-0 min-w-0">
                    <WorkspaceCellView cell={cell} selected={cell.id === selectedCell.id} onSelect={() => setSelectedCellId(cell.id)} layout={layout} locked={locked} compact={compact} onMove={place} onReorder={(paneId, direction) => change({ type: "reorder", paneId, direction })} focused={focusedCell === cell.id} obscured={Boolean(focusedCell && focusedCell !== cell.id)} focusBounds={focusBounds} dragging={Boolean(dragged)} canClose={panes.length > 1} canSplitHorizontal={layout.columns.length < MAX_COLUMNS} canSplitVertical={column.cells.length < MAX_ROWS}
                      renderPanel={(type) => renderPanel(type, openChart, () => { const pane = panes.find((pane) => pane.type === type); if (pane) change({ type: "remove", paneId: pane.id }); })}
                      onActivate={(paneId) => dispatch({ type: "activate", paneId })}
                      onClose={(paneId) => { setFocusedCell(null); change({ type: "remove", paneId }); }}
                      onPicker={(paneId, placement) => showPicker({ paneId, cellId: cell.id, placement })}
                      onFocus={() => setFocusedCell((current) => current === cell.id ? null : cell.id)} />
                  </Panel>
                </Fragment>)}
              </WorkspacePanelGroup>
            </Panel>
          </Fragment>)}
        </WorkspacePanelGroup>}
      </div>
      <DragOverlay dropAnimation={null}>{dragged && <div className="flex items-center gap-2 rounded-lg border border-blue-500/40 bg-surface-1 px-3 py-2 text-xs shadow-xl"><GripVertical className="h-4 w-4 text-blue-500" />{panelDefinition(dragged.type).label}</div>}</DragOverlay>
    </DndContext>
    {commandsOpen && <WorkspaceCommandPalette onClose={() => setCommandsOpen(false)} present={panes.map((pane) => pane.type)} onPanel={revealPanel} desks={saved} onDesk={(desk) => apply(desk.layout)} commands={[
      { id: "desks", label: "Manage saved desks and presets", keywords: "save import export", run: () => setDeskDialog(true) },
      { id: "add", label: "Browse panel catalog", shortcut: "Alt+P", disabled: locked, run: () => showPicker({ cellId: selectedCell.id, placement: "tab" }) },
      { id: "undo", label: "Undo layout change", shortcut: "Alt+Z", disabled: locked || !history.past.length, run: () => restoreHistory("undo") },
      { id: "redo", label: "Redo layout change", shortcut: "Alt+Shift+Z", disabled: locked || !history.future.length, run: () => restoreHistory("redo") },
      { id: "lock", label: locked ? "Unlock layout" : "Lock layout", run: () => setLocked(!locked) },
      { id: "density", label: compact ? "Use comfortable panel headers" : "Use compact panel headers", run: () => setCompact(!compact) },
      { id: "balance", label: "Balance panel sizes", disabled: locked, run: () => { change({ type: "balance" }); setLayoutEpoch((epoch) => epoch + 1); } },
      { id: "theme", label: theme === "dark" ? "Switch to light mode" : "Switch to dark mode", run: () => setTheme(theme === "dark" ? "light" : "dark") },
      ...(focusedCell ? [{ id: "restore", label: "Exit panel focus", shortcut: "Esc", run: () => setFocusedCell(null) }] : []),
    ]} />}

    <Dialog open={Boolean(picker)} onOpenChange={(open) => { if (!open) setPicker(null); }}>
      <DialogContent className="flex h-[min(680px,85dvh)] flex-col gap-3 overflow-hidden sm:max-w-3xl">
        <DialogHeader><DialogTitle>{picker?.paneId ? "Replace panel" : "Add a panel"}</DialogTitle><DialogDescription>Tools already in WOWS, arranged for your workflow. Add beside a group or stack as tabs. Panel menus offer movement controls too.</DialogDescription></DialogHeader>
        {!picker?.paneId && <p className="text-[11px] text-text-muted">Adding to <span className="font-medium text-text-primary">{panelDefinition(pickerPanel?.type ?? "chart").label}</span> · Use placement to split this group.</p>}
        <div className="flex flex-wrap gap-2">
          <label className="flex min-w-48 flex-1 items-center gap-2 rounded-lg border border-hairline px-3"><Search className="h-4 w-4 text-text-muted" /><input autoFocus className="h-9 w-full bg-transparent text-sm outline-none" placeholder="Search heatmap, economy, news…" aria-label="Search panels" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          {!picker?.paneId && <select aria-label="Panel placement" value={picker?.placement ?? "tab"} onChange={(event) => setPicker((current) => current ? { ...current, placement: event.target.value as Placement } : current)} className="rounded-lg border border-hairline bg-surface-1 px-2 text-xs">
            <option value="tab">As a tab</option><option value="right" disabled={layout.columns.length >= MAX_COLUMNS}>New column right</option><option value="left" disabled={layout.columns.length >= MAX_COLUMNS}>New column left</option><option value="below" disabled={pickerRows >= MAX_ROWS}>Split below</option><option value="above" disabled={pickerRows >= MAX_ROWS}>Split above</option>
          </select>}
        </div>
        <div className={`${styles.pickerCategories} flex gap-1 overflow-x-auto`}>{["All", "Markets", "Macro", "Trading", "Research"].map((item) => <button type="button" key={item} className={`${button} ${category === item ? "bg-blue-500/10 !text-blue-500" : ""}`} onClick={() => setCategory(item)}>{item}</button>)}</div>
        <div className={`${styles.pickerList} grid content-start gap-2 pr-1 sm:grid-cols-2`}>
          {PANEL_CATALOG.filter((item) => (category === "All" || item.category === category) && `${item.label} ${item.description}`.toLowerCase().includes(search.toLowerCase())).map((item) => {
            const exists = panes.some((pane) => pane.type === item.type);
            return <button type="button" key={item.type} className="group flex gap-3 rounded-lg border border-hairline bg-surface-1 p-3 text-left transition-colors hover:border-blue-500/60 hover:bg-blue-500/5 focus-visible:outline-blue-500" onClick={() => selectPanel(item.type)}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-hairline bg-surface-0 text-blue-500"><WorkspacePanelIcon type={item.type} className="h-5 w-5" /></span><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2 text-xs font-semibold">{item.label}{exists ? <Check className="h-3.5 w-3.5 text-blue-500" /> : <Plus className="h-3.5 w-3.5 text-text-muted group-hover:text-blue-500" />}</span><span className="mt-1 block text-[11px] leading-relaxed text-text-muted">{item.description}</span><span className="mt-2 block text-[9px] font-medium uppercase tracking-wider text-blue-500">{exists ? "On your desk · click to show" : item.category}</span></span>
            </button>;
          })}
          {!PANEL_CATALOG.some((item) => (category === "All" || item.category === category) && `${item.label} ${item.description}`.toLowerCase().includes(search.toLowerCase())) && <p className="p-6 text-xs text-text-muted">No panels match your search.</p>}
        </div>
      </DialogContent>
    </Dialog>

    <Dialog open={deskDialog} onOpenChange={setDeskDialog}>
      <DialogContent className="max-h-[85dvh] overflow-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>Workspace desks</DialogTitle><DialogDescription>Your arrangement auto-saves on this device. Save named desks to switch between setups, or export a portable copy.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-2">{([['chart', 'Chart desk'], ['markets', 'Markets desk'], ['crypto', 'Crypto desk'], ['macro', 'World macro desk']] as const).map(([id, title]) => <button type="button" key={id} className="rounded-lg border border-hairline p-3 text-left hover:border-blue-500/50 hover:bg-blue-500/5" onClick={() => { onPresetApply?.(id); apply(createDeskPreset(id)); setDeskDialog(false); }}><WorkspaceDeskPreview layout={createDeskPreset(id)} /><span className="text-xs font-semibold">{title}</span><span className="mt-1 block text-[10px] text-text-muted">{id === "chart" ? "Chart + watchlist with news tab" : id === "markets" ? "Two stacked charts, breadth & research tabs" : id === "crypto" ? "Chart & research tabs, breadth, venues, tape & depth" : "World map, policy, calendar & yields"}</span></button>)}</div>
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); saveDesk(); }}><input value={name} maxLength={60} onChange={(event) => setName(event.target.value)} placeholder="Name this desk…" aria-label="Desk name" className="h-9 min-w-0 flex-1 rounded-lg border border-hairline bg-surface-1 px-3 text-xs" /><button type="submit" disabled={!name.trim()} className={`${button} !h-9 bg-blue-500/10 !text-blue-500`}><Save className="h-3.5 w-3.5" />Save desk</button></form>
        {saved.some((desk) => desk.name === name.trim()) && <p className="text-[11px] text-amber-500">Saving will update the desk with this name.</p>}
        <div className="space-y-1">{saved.map((desk) => <div key={desk.id} className="flex items-center gap-2 rounded-lg border border-hairline px-3 py-1"><button type="button" className="min-w-0 flex-1 py-2 text-left text-xs" onClick={() => { apply(desk.layout); setDeskDialog(false); }}><span className="block truncate font-semibold">{desk.name}</span><span className="text-[10px] text-text-muted">{allPanes(desk.layout).length} panels · This device</span></button><button type="button" className={iconButton} aria-label={`Delete ${desk.name}`} onClick={() => persistDesks(saved.filter((item) => item.id !== desk.id))}><Trash2 className="h-3.5 w-3.5" /></button></div>)}</div>
        <div className="flex flex-wrap gap-1 border-t border-hairline pt-3">
          <button type="button" className={button} onClick={() => {
            const url = URL.createObjectURL(new Blob([JSON.stringify(layout, null, 2)], { type: "application/json" }));
            const anchor = document.createElement("a"); anchor.href = url; anchor.download = "wows-workspace.json"; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}><Download className="h-3.5 w-3.5" />Export</button>
          <button type="button" className={button} onClick={() => importRef.current?.click()}><Upload className="h-3.5 w-3.5" />Import</button>
          <button type="button" className={`${button} ml-auto`} onClick={() => { apply(createDeskPreset("chart")); setDeskDialog(false); }}><RotateCcw className="h-3.5 w-3.5" />Reset layout</button>
          <input ref={importRef} type="file" accept="application/json,.json" aria-label="Import workspace file" className="hidden" onChange={async (event) => {
            const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
            try { if (file.size > 100_000) throw new Error(); const parsed = parsePanelLayout(JSON.parse(await file.text())); if (!parsed) throw new Error(); apply(parsed); setDeskDialog(false); toast.success("Workspace imported."); }
            catch { toast.error("This file is not a valid WOWS workspace."); }
          }} />
        </div>
        <p className="text-[10px] text-text-muted">Alt+K finds tools and commands. Alt+P adds panels. Alt+Z / Alt+Shift+Z undo and redo up to 30 layout changes. Escape exits panel focus. Applying a desk unlocks the layout.</p>
      </DialogContent>
    </Dialog>
  </div>
    {orderTicket}
    <aside className={styles.rail} aria-label="Workspace tool launcher">
      <button type="button" className={styles.railButton} disabled={!theme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
      <span className="my-1 h-px w-5 shrink-0 bg-[var(--neu-rim-dark)]" />
      {(["watchlist", "news", "schema", "alerts", "portfolio", "orderbook", "economic-calendar"] as const).map((type) => <button type="button" key={type} className={styles.railButton} data-active={panes.some((pane) => pane.type === type)} aria-label={`Show ${panelDefinition(type).label}`} title={`Show ${panelDefinition(type).label}`} onClick={() => revealPanel(type)}><WorkspacePanelIcon type={type} /></button>)}
      <span className="mt-auto" />
      <button type="button" className={styles.railButton} onClick={() => showPicker({ cellId: selectedCell.id, placement: "tab" })} title="Browse all panels (Alt+P)" aria-label="Browse all panels"><Plus className="h-4 w-4" /></button>
    </aside>
  </div></WorkspaceMacroProvider>;
}

function WorkspaceSeparator({ vertical = false, locked, onCheckpoint }: { vertical?: boolean; locked: boolean; onCheckpoint: () => void }) {
  return <Separator onPointerDownCapture={onCheckpoint} onKeyDownCapture={(event) => { if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) onCheckpoint(); }} className={`relative shrink-0 touch-none rounded bg-surface-0 transition-colors hover:bg-blue-500/30 focus-visible:bg-blue-500/40 ${vertical ? `w-1.5 ${locked ? "" : "cursor-col-resize"}` : `h-1.5 ${locked ? "" : "cursor-row-resize"}`}`} />;
}

function PaneTab({ pane, active, locked, onActivate }: { pane: WorkspacePane; active: boolean; locked: boolean; onActivate: () => void }) {
  const { listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({ id: pane.id, disabled: locked });
  return <div role="presentation" ref={setNodeRef} className={`flex shrink-0 items-center rounded-t border-b-2 ${active ? "border-blue-500 bg-blue-500/5 text-text-primary" : "border-transparent text-text-muted"}`} style={{ opacity: isDragging ? .3 : 1 }}>
    {!locked && <span aria-hidden ref={setActivatorNodeRef} {...listeners} className="cursor-grab touch-none px-1 py-2 text-text-muted hover:text-blue-500 active:cursor-grabbing" title="Drag to an edge to split, or to the center to stack as tabs"><GripVertical className="h-3 w-3" /></span>}
    <button type="button" role="tab" tabIndex={active ? 0 : -1} aria-selected={active} id={`tab-${pane.id}`} aria-controls={`panel-${pane.id}`} className={`whitespace-nowrap py-2 pr-2 ${locked ? "pl-2" : ""} text-[10px] font-semibold outline-blue-500`} onClick={onActivate}>{panelDefinition(pane.type).label}</button>
  </div>;
}

function WorkspaceCellView({ cell, selected, onSelect, layout, locked, compact, onMove, onReorder, focused, obscured, focusBounds, dragging, canClose, canSplitHorizontal, canSplitVertical, renderPanel, onActivate, onClose, onPicker, onFocus }: {
  cell: WorkspaceCell; selected: boolean; onSelect: () => void; layout: PanelLayout; locked: boolean; compact: boolean; onMove: (pane: WorkspacePane, cellId: string, placement: Placement) => void; onReorder: (paneId: string, direction: -1 | 1) => void; focused: boolean; obscured: boolean; focusBounds: React.CSSProperties; dragging: boolean; canClose: boolean; canSplitHorizontal: boolean; canSplitVertical: boolean;
  renderPanel: (type: WorkspacePanelType) => React.ReactNode; onActivate: (id: string) => void; onClose: (id: string) => void; onPicker: (id: string | undefined, placement: Placement) => void; onFocus: () => void;
}) {
  // Keep chart and form state when switching tabs; unopened tabs do not fetch until first shown.
  const [visited, setVisited] = useState<string[]>([cell.active]);
  useEffect(() => {
    setVisited((ids) => {
      const next = ids.filter((id) => cell.panes.some((pane) => pane.id === id));
      if (!next.includes(cell.active)) next.push(cell.active);
      return next.length === ids.length && next.every((id, index) => id === ids[index]) ? ids : next;
    });
  }, [cell.active, cell.panes]);
  return <section onFocusCapture={onSelect} onPointerDownCapture={onSelect} data-selected={selected} className={`${styles.cell} relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-md border border-[var(--neu-rim-dark)] bg-surface-1`} style={focused ? focusBounds : obscured ? { visibility: "hidden" } : undefined} aria-label={`${panelDefinition(cell.panes.find((pane) => pane.id === cell.active)!.type).label} panel`}>
    <header className={`flex ${compact ? "h-8" : "h-10"} shrink-0 items-center border-b border-[var(--neu-rim-dark)] bg-surface-2/50 pl-1 pr-1`}>
      <div role="tablist" aria-label="Workspace panel tabs" className="flex min-w-0 flex-1 overflow-x-auto" onKeyDown={(event) => {
        if (!(event.target as HTMLElement).matches('[role="tab"]') || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const index = cell.panes.findIndex((pane) => pane.id === cell.active);
        const next = event.key === "Home" ? 0 : event.key === "End" ? cell.panes.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + cell.panes.length) % cell.panes.length;
        onActivate(cell.panes[next].id);
        event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
      }}>{cell.panes.map((pane) => <PaneTab key={pane.id} pane={pane} locked={locked} active={cell.active === pane.id} onActivate={() => onActivate(pane.id)} />)}</div>
      <button type="button" className={iconButton} disabled={locked} onClick={() => onPicker(undefined, "tab")} aria-label="Add tab" title="Add a panel as a tab"><Plus className="h-3 w-3" /></button>
      <WorkspacePanelMenu cell={cell} layout={layout} locked={locked} focused={focused} className={iconButton} onReplace={() => onPicker(cell.active, "tab")} onFocus={onFocus} onClose={() => onClose(cell.active)} onMove={onMove} onReorder={(direction) => onReorder(cell.active, direction)} />
      <button type="button" className={iconButton} onClick={onFocus} aria-label={focused ? "Restore panel size" : "Maximize panel"} title={focused ? "Restore (Escape)" : "Focus this panel"}>{focused ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}</button>
      <button type="button" className={iconButton} disabled={!canClose || locked} onClick={() => onClose(cell.active)} aria-label="Close panel" title="Close this panel"><X className="h-3 w-3" /></button>
    </header>
    <div className={`relative min-h-0 min-w-0 flex-1 overflow-hidden ${styles.surface}`}>
      {cell.panes.map((pane) => (
        <div key={`${pane.id}:${pane.type}`} id={`panel-${pane.id}`} role="tabpanel" aria-labelledby={`tab-${pane.id}`} hidden={cell.active !== pane.id} className="h-full min-h-0 overflow-hidden">
          {(visited.includes(pane.id) || cell.active === pane.id) && (
            <React.Activity mode={(!obscured && cell.active === pane.id) || ["chart", "schema", "alerts"].includes(pane.type) ? "visible" : "hidden"}>
              <PanelErrorBoundary>{renderPanel(pane.type)}</PanelErrorBoundary>
            </React.Activity>
          )}
        </div>
      ))}
    </div>
    {dragging && !locked && !obscured && <div className="absolute inset-0 z-40 grid grid-cols-3 grid-rows-3 gap-1 bg-surface-0/70 p-3 backdrop-blur-[2px]">
      {canSplitVertical && <DropTarget cellId={cell.id} placement="above" className="col-start-2 row-start-1" label="Split above" />}
      {canSplitHorizontal && <DropTarget cellId={cell.id} placement="left" className="col-start-1 row-start-2" label="New column" />}
      <DropTarget cellId={cell.id} placement="tab" className="col-start-2 row-start-2" label="Stack as tabs" />
      {canSplitHorizontal && <DropTarget cellId={cell.id} placement="right" className="col-start-3 row-start-2" label="New column" />}
      {canSplitVertical && <DropTarget cellId={cell.id} placement="below" className="col-start-2 row-start-3" label="Split below" />}
    </div>}
  </section>;
}

function DropTarget({ cellId, placement, className, label }: { cellId: string; placement: Placement; className: string; label: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: `${cellId}:${placement}`, data: { cellId, placement } });
  return <div ref={setNodeRef} className={`${className} grid min-h-0 min-w-0 place-items-center rounded-lg border border-dashed p-1 text-center text-[10px] font-semibold ${isOver ? "border-blue-400 bg-blue-500/40 text-text-primary" : "border-blue-500/40 bg-surface-1/80 text-text-muted"}`}>{label}</div>;
}


