"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  GripVertical,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  RotateCcw,
} from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Group,
  Panel,
  Separator,
  type GroupImperativeHandle,
  type Layout,
} from "react-resizable-panels";
import {
  TAPE_DOCK_POSITIONS,
  TOOLS_DOCK_POSITIONS,
  DOCK_SIZE_LIMITS,
  WORKSTATION_DOCK_STORAGE_KEY,
  clampDockSize,
  cloneDefaultWorkstationDockLayout,
  moveDockPanel,
  parseWorkstationDockLayout,
  type DockPanelId,
  type DockPosition,
  type TapeDockPosition,
  type ToolsDockPosition,
  type WorkstationDockLayout as DockLayoutState,
} from "@/lib/workstation/dock-layout";

interface WorkstationDockLayoutProps {
  chart: React.ReactNode;
  chartClassName: string;
  tools: React.ReactNode;
  toolsClassName: string;
  toolsOpen: boolean;
  tape: React.ReactNode | ((position: TapeDockPosition) => React.ReactNode);
  tapeOpen: boolean;
  desktop: boolean | null;
  rail?: React.ReactNode | ((position: ToolsDockPosition) => React.ReactNode);
  orderTicket?: React.ReactNode;
  onToolsPositionChange?: (position: ToolsDockPosition) => void;
  tapeHeaderExtra?: React.ReactNode;
}

const POSITION_LABELS: Record<DockPosition, string> = {
  left: "Left",
  right: "Right",
  top: "Top",
  bottom: "Bottom",
};

const POSITION_ICONS = {
  left: PanelLeft,
  right: PanelRight,
  top: PanelTop,
  bottom: PanelBottom,
} satisfies Record<DockPosition, React.ComponentType<{ className?: string }>>;

const PANEL_LABELS: Record<DockPanelId, string> = {
  tape: "Live Tape",
  tools: "Workstation Tools",
};

const DND_MEASURING = {
  droppable: { strategy: MeasuringStrategy.Always },
} as const;

function isDockPanelId(value: unknown): value is DockPanelId {
  return value === "tape" || value === "tools";
}

function isDockPosition(value: unknown): value is DockPosition {
  return value === "left" || value === "right" || value === "top" || value === "bottom";
}

function isHorizontalTapePosition(position: TapeDockPosition): boolean {
  return position === "left" || position === "right";
}

function loadStoredLayout(): DockLayoutState {
  try {
    const raw = window.localStorage.getItem(WORKSTATION_DOCK_STORAGE_KEY);
    return raw ? parseWorkstationDockLayout(JSON.parse(raw)) : cloneDefaultWorkstationDockLayout();
  } catch {
    return cloneDefaultWorkstationDockLayout();
  }
}

export default function WorkstationDockLayout({
  chart,
  chartClassName,
  tools,
  toolsClassName,
  toolsOpen,
  tape,
  tapeOpen,
  desktop,
  rail,
  orderTicket,
  onToolsPositionChange,
  tapeHeaderExtra,
}: WorkstationDockLayoutProps) {
  const [layout, setLayout] = useState<DockLayoutState>(cloneDefaultWorkstationDockLayout);
  const [activePanel, setActivePanel] = useState<DockPanelId | null>(null);
  const [storageReady, setStorageReady] = useState(false);
  const toolsGroupRef = useRef<GroupImperativeHandle | null>(null);
  const tapeGroupRef = useRef<GroupImperativeHandle | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor),
  );

  useEffect(() => {
    onToolsPositionChange?.(layout.positions.tools);
  }, [layout.positions.tools, onToolsPositionChange]);

  useEffect(() => {
    setLayout(loadStoredLayout());
    setStorageReady(true);
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(WORKSTATION_DOCK_STORAGE_KEY, JSON.stringify(layout));
      } catch {
        // Storage can be unavailable in private browsing and embedded webviews.
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [layout, storageReady]);

  useEffect(() => {
    if (!activePanel) return;
    document.body.classList.add("workstation-panel-dragging");
    return () => document.body.classList.remove("workstation-panel-dragging");
  }, [activePanel]);

  const movePanel = useCallback((panel: DockPanelId, position: DockPosition) => {
    setLayout((current) => panel === "tools"
      ? moveDockPanel(current, "tools", position as ToolsDockPosition)
      : moveDockPanel(current, "tape", position as TapeDockPosition));
  }, []);

  const resetLayout = useCallback(() => {
    const defaults = cloneDefaultWorkstationDockLayout();
    setLayout(defaults);

    // defaultSize only affects a Panel's first mount. Apply the reset to the
    // live groups too so the visible separators move immediately.
    if (toolsOpen) {
      toolsGroupRef.current?.setLayout({
        "workspace-main": 100 - defaults.sizes.tools,
        tools: defaults.sizes.tools,
      });
    }
    if (tapeOpen) {
      tapeGroupRef.current?.setLayout({
        chart: 100 - defaults.sizes.tape,
        tape: defaults.sizes.tape,
      });
    }
  }, [tapeOpen, toolsOpen]);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const panel = event.active.data.current?.panel;
    const position = event.over?.data.current?.position;
    setActivePanel(null);
    if (isDockPanelId(panel) && isDockPosition(position)) movePanel(panel, position);
  }, [movePanel]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    const panel = event.active.data.current?.panel;
    setActivePanel(isDockPanelId(panel) ? panel : null);
  }, []);

  const handleDragCancel = useCallback(() => {
    setActivePanel(null);
  }, []);

  const saveToolsSize = useCallback((sizes: Layout) => {
    const size = sizes.tools;
    if (typeof size !== "number") return;
    setLayout((current) => {
      const next = clampDockSize("tools", size);
      return Math.abs(next - current.sizes.tools) < 0.01
        ? current
        : { ...current, sizes: { ...current.sizes, tools: next } };
    });
  }, []);

  const saveTapeSize = useCallback((sizes: Layout) => {
    const size = sizes.tape;
    if (typeof size !== "number") return;
    setLayout((current) => {
      const next = clampDockSize("tape", size);
      return Math.abs(next - current.sizes.tape) < 0.01
        ? current
        : { ...current, sizes: { ...current.sizes, tape: next } };
    });
  }, []);

  const chartPane = <div className={chartClassName}>{chart}</div>;
  const toolsPane = toolsOpen ? (
    <DockPanelShell
      panel="tools"
      position={layout.positions.tools}
      allowedPositions={TOOLS_DOCK_POSITIONS}
      className={toolsClassName}
      onMove={movePanel}
      onReset={resetLayout}
    >
      {tools}
    </DockPanelShell>
  ) : null;

  const tapePane = (
    <Panel
      id="tape"
      key="tape"
      defaultSize={`${layout.sizes.tape}%`}
      minSize={`${DOCK_SIZE_LIMITS.tape.minimum}%`}
      maxSize={`${DOCK_SIZE_LIMITS.tape.maximum}%`}
      className="min-h-0"
    >
      <DockPanelShell
        panel="tape"
        position={layout.positions.tape}
        allowedPositions={TAPE_DOCK_POSITIONS}
        className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-surface-1"
        onMove={movePanel}
        onReset={resetLayout}
        headerExtra={tapeHeaderExtra}
      >
        {typeof tape === "function" ? tape(layout.positions.tape) : tape}
      </DockPanelShell>
    </Panel>
  );

  const chartResizablePane = (
    <Panel id="chart" key="chart" minSize={220} className="min-h-0 min-w-0">
      {chartPane}
    </Panel>
  );

  const tapeIsHorizontal = isHorizontalTapePosition(layout.positions.tape);
  const tapeComesFirst = layout.positions.tape === "top" || layout.positions.tape === "left";
  const tapeSplitOrientation = tapeIsHorizontal ? "horizontal" : "vertical";
  const tapeSeparatorOrientation = tapeIsHorizontal ? "vertical" : "horizontal";

  const mainPane = (
    <Panel id="workspace-main" key="workspace-main" minSize={320} className="min-h-0 min-w-0">
      <div className="relative flex h-full min-h-0 min-w-0 flex-1 overflow-hidden">
        {layout.positions.tools === "left" && orderTicket}
        <div className="relative h-full min-h-0 min-w-0 flex-1 overflow-hidden">
          <Group
            key={`workstation-tape-split:${layout.positions.tape}`}
            id={`workstation-tape-split:${layout.positions.tape}`}
            groupRef={tapeGroupRef}
            orientation={tapeSplitOrientation}
            className="h-full min-h-0 w-full"
            onLayoutChanged={saveTapeSize}
          >
            {tapeOpen && tapeComesFirst && tapePane}
            {tapeOpen && tapeComesFirst && <DockSeparator orientation={tapeSeparatorOrientation} />}
            {chartResizablePane}
            {tapeOpen && !tapeComesFirst && <DockSeparator orientation={tapeSeparatorOrientation} />}
            {tapeOpen && !tapeComesFirst && tapePane}
          </Group>
        </div>
        {layout.positions.tools === "right" && orderTicket}
      </div>
    </Panel>
  );

  const toolsResizablePane = toolsOpen ? (
    <Panel
      id="tools"
      key="tools"
      defaultSize={`${layout.sizes.tools}%`}
      minSize={`${DOCK_SIZE_LIMITS.tools.minimum}%`}
      maxSize={`${DOCK_SIZE_LIMITS.tools.maximum}%`}
      className="min-h-0 min-w-0 h-full overflow-hidden"
    >
      {toolsPane}
    </Panel>
  ) : null;

  const renderedRail = typeof rail === "function" ? rail(layout.positions.tools) : rail;

  // Keep one DndContext with the same event-prop shape across the initial
  // unknown viewport and later desktop/mobile result. dnd-kit tracks the rest
  // props with Object.values(props); adding callbacks after hydration changes
  // that dependency array's length and React correctly warns about it.
  return (
    <DndContext
      id="workstation-dock-dnd"
      sensors={sensors}
      collisionDetection={pointerWithin}
      measuring={DND_MEASURING}
      autoScroll={false}
      onDragStart={handleDragStart}
      onDragCancel={handleDragCancel}
      onDragEnd={handleDragEnd}
    >
      {desktop !== true || !storageReady ? (
        // Pairlens swaps its desktop pane board for a separate mobile shell.
        // Keep WOWS' existing portrait/landscape navigation below 1024px.
        <>
          {chartPane}
          {orderTicket}
          {toolsPane}
          {renderedRail}
        </>
      ) : (
        <div className="relative flex h-full min-h-0 min-w-0 flex-1 overflow-hidden bg-[var(--neu-bg)]">
          {layout.positions.tools === "left" && renderedRail}
          <div className="relative flex h-full min-h-0 min-w-0 flex-1 overflow-hidden">
            <div className="relative h-full min-h-0 min-w-0 flex-1 overflow-hidden">
              <Group
                key={`workstation-tools-split:${layout.positions.tools}`}
                id={`workstation-tools-split:${layout.positions.tools}`}
                groupRef={toolsGroupRef}
                orientation="horizontal"
                className="h-full min-h-0 w-full"
                onLayoutChanged={saveToolsSize}
              >
                {layout.positions.tools === "left" && toolsResizablePane}
                {layout.positions.tools === "left" && toolsOpen && <DockSeparator orientation="vertical" />}
                {mainPane}
                {layout.positions.tools === "right" && toolsOpen && <DockSeparator orientation="vertical" />}
                {layout.positions.tools === "right" && toolsResizablePane}
              </Group>
              {activePanel && (
                <DockDropZones
                  panel={activePanel}
                  currentPosition={layout.positions[activePanel]}
                />
              )}
            </div>
          </div>
          {layout.positions.tools === "right" && renderedRail}
        </div>
      )}

      <DragOverlay
        dropAnimation={null}
        style={{ width: "auto", height: "auto" }}
        className="pointer-events-none !w-auto !h-auto"
      >
        {activePanel && (
          <div className="inline-flex w-max items-center gap-2 rounded-xl neu-card px-3 py-1.5 text-xs font-semibold text-text-primary shadow-2xl pointer-events-none select-none">
            <GripVertical className="h-4 w-4 shrink-0 text-accent-ink" />
            <span>{PANEL_LABELS[activePanel]}</span>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

function DockSeparator({ orientation }: { orientation: "horizontal" | "vertical" }) {
  return (
    <Separator
      className={`group relative z-30 shrink-0 touch-none bg-[var(--neu-bg)] outline-none ${
        orientation === "vertical"
          ? "w-2.5 cursor-col-resize before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2"
          : "h-2.5 cursor-row-resize before:absolute before:inset-x-0 before:top-1/2 before:h-px before:-translate-y-1/2"
      } before:bg-[var(--neu-rim-dark)] before:transition-colors hover:before:bg-brand-400 active:before:bg-brand-400`}
    />
  );
}

interface DockPanelShellProps {
  panel: DockPanelId;
  position: DockPosition;
  allowedPositions: readonly DockPosition[];
  className: string;
  children: React.ReactNode;
  onMove: (panel: DockPanelId, position: DockPosition) => void;
  onReset: () => void;
  headerExtra?: React.ReactNode;
}

function DockPanelShell({
  panel,
  position,
  allowedPositions,
  className,
  children,
  onMove,
  onReset,
  headerExtra,
}: DockPanelShellProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: `workstation-dock:${panel}`,
    data: { panel },
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={`${PANEL_LABELS[panel]} dock`}
      className={`${className} relative`}
      style={{ opacity: isDragging ? 0.35 : 1 }}
    >
      <div className={`hidden h-9 shrink-0 items-center gap-1.5 border-b border-[var(--neu-rim-dark)] ${
        panel === 'tape'
          ? 'bg-white dark:bg-gradient-to-b dark:from-[var(--neu-surface-raised)] dark:to-[var(--neu-surface)]'
          : 'bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)]'
      } px-2.5 lg:flex`}>
        <button
          ref={setActivatorNodeRef}
          type="button"
          aria-label={`Move ${PANEL_LABELS[panel]}`}
          title={`Drag ${PANEL_LABELS[panel]} to another edge`}
          className="group flex h-6.5 shrink-0 cursor-grab items-center gap-1.5 rounded-lg px-1.5 text-left text-[11px] font-semibold text-text-secondary outline-none transition-colors hover:text-text-primary active:cursor-grabbing"
          suppressHydrationWarning
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3.5 w-3.5 shrink-0 text-text-muted transition-colors group-hover:text-accent-ink" />
          <span className="truncate">{PANEL_LABELS[panel]}</span>
        </button>

        {headerExtra}

        <span className="ml-auto hidden text-[9px] font-medium text-text-muted 2xl:inline">Drag to dock</span>
        <div className="flex items-center rounded-xl neu-inset-sm p-0.5 ml-auto 2xl:ml-0" role="group" aria-label={`Dock ${PANEL_LABELS[panel]}`}>
          {allowedPositions.map((candidate) => {
            const Icon = POSITION_ICONS[candidate];
            const selected = candidate === position;
            return (
              <button
                key={candidate}
                type="button"
                aria-label={`Dock ${PANEL_LABELS[panel]} ${POSITION_LABELS[candidate].toLowerCase()}`}
                aria-pressed={selected}
                title={selected ? `Docked ${POSITION_LABELS[candidate]}` : `Dock ${POSITION_LABELS[candidate]}`}
                onClick={() => onMove(panel, candidate)}
                className={`flex h-5 w-5 items-center justify-center rounded-lg outline-none transition-all cursor-pointer ${
                  selected
                    ? "neu-convex text-accent-ink font-bold shadow-xs"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                <Icon className="h-3 w-3" />
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onReset}
          aria-label="Reset workstation panel layout"
          title="Reset panel layout"
          className="neu-btn flex h-6 w-6 items-center justify-center rounded-lg text-text-muted outline-none hover:text-text-primary cursor-pointer transition-all"
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
    </section>
  );
}

function DockDropZones({
  panel,
  currentPosition,
}: {
  panel: DockPanelId;
  currentPosition: DockPosition;
}) {
  const positions = (panel === "tools" ? TOOLS_DOCK_POSITIONS : TAPE_DOCK_POSITIONS)
    .filter((position) => position !== currentPosition);
  return (
    <div className="pointer-events-auto absolute inset-0 z-50 cursor-grabbing bg-surface-0/45 backdrop-blur-[1px]">
      {positions.map((position) => (
        <DockDropZone key={position} position={position} />
      ))}
    </div>
  );
}

function DockDropZone({ position }: { position: DockPosition }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `workstation-dock-zone:${position}`,
    data: { position },
  });
  const Icon = POSITION_ICONS[position];
  const placement: Record<DockPosition, string> = {
    left: "left-3 top-[26%] h-[48%] w-[22%]",
    right: "right-3 top-[26%] h-[48%] w-[22%]",
    top: "left-[28%] top-3 h-[22%] w-[44%]",
    bottom: "bottom-3 left-[28%] h-[22%] w-[44%]",
  };

  return (
    <div
      ref={setNodeRef}
      data-dock-drop-position={position}
      className={`absolute flex items-center justify-center rounded-xl border-2 border-dashed transition-[transform,background-color,border-color,box-shadow] duration-150 ${placement[position]} ${
        isOver
          ? "scale-[1.025] border-accent-ink bg-accent-ink/20 text-accent-ink shadow-xl shadow-black/20"
          : "border-hairline bg-surface-1/90 text-text-secondary shadow-sm"
      }`}
    >
      <div className="flex items-center gap-2 rounded-lg border border-hairline bg-surface-1/95 px-3 py-2 text-xs font-semibold shadow-md">
        <Icon className="h-4 w-4" />
        {isOver ? "Release" : "Dock"} {POSITION_LABELS[position]}
      </div>
    </div>
  );
}
