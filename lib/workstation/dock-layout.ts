export const WORKSTATION_DOCK_STORAGE_KEY = "wows:workstation-dock-layout:v2";

export const TOOLS_DOCK_POSITIONS = ["left", "right"] as const;
export const TAPE_DOCK_POSITIONS = ["top", "bottom", "left", "right"] as const;

export type ToolsDockPosition = (typeof TOOLS_DOCK_POSITIONS)[number];
export type TapeDockPosition = (typeof TAPE_DOCK_POSITIONS)[number];
export type DockPosition = ToolsDockPosition | TapeDockPosition;
export type DockPanelId = "tape" | "tools";

export const DOCK_SIZE_LIMITS = {
  tape: { minimum: 20, maximum: 65 },
  tools: { minimum: 18, maximum: 45 },
} as const satisfies Record<DockPanelId, { minimum: number; maximum: number }>;

export interface WorkstationDockLayout {
  version: 2;
  positions: {
    tape: TapeDockPosition;
    tools: ToolsDockPosition;
  };
  sizes: {
    tape: number;
    tools: number;
  };
}

export const DEFAULT_WORKSTATION_DOCK_LAYOUT: WorkstationDockLayout = {
  version: 2,
  positions: {
    tape: "bottom",
    tools: "right",
  },
  sizes: {
    tape: 30,
    tools: 24,
  },
};

const isToolsPosition = (value: unknown): value is ToolsDockPosition =>
  typeof value === "string" && TOOLS_DOCK_POSITIONS.includes(value as ToolsDockPosition);

const isTapePosition = (value: unknown): value is TapeDockPosition =>
  typeof value === "string" && TAPE_DOCK_POSITIONS.includes(value as TapeDockPosition);

export function cloneDefaultWorkstationDockLayout(): WorkstationDockLayout {
  return {
    ...DEFAULT_WORKSTATION_DOCK_LAYOUT,
    positions: { ...DEFAULT_WORKSTATION_DOCK_LAYOUT.positions },
    sizes: { ...DEFAULT_WORKSTATION_DOCK_LAYOUT.sizes },
  };
}

export function clampDockSize(panel: DockPanelId, size: number): number {
  const { minimum, maximum } = DOCK_SIZE_LIMITS[panel];
  return Math.round(Math.min(maximum, Math.max(minimum, size)) * 100) / 100;
}

export function parseWorkstationDockLayout(value: unknown): WorkstationDockLayout {
  if (!value || typeof value !== "object") return cloneDefaultWorkstationDockLayout();

  const candidate = value as Partial<WorkstationDockLayout>;
  if (candidate.version !== 2) return cloneDefaultWorkstationDockLayout();
  const tape = candidate.positions?.tape;
  const tools = candidate.positions?.tools;
  if (!isTapePosition(tape) || !isToolsPosition(tools)) {
    return cloneDefaultWorkstationDockLayout();
  }

  const tapeSize = candidate.sizes?.tape;
  const toolsSize = candidate.sizes?.tools;
  return {
    version: 2,
    positions: { tape, tools },
    sizes: {
      tape: typeof tapeSize === "number" && Number.isFinite(tapeSize)
        ? clampDockSize("tape", tapeSize)
        : DEFAULT_WORKSTATION_DOCK_LAYOUT.sizes.tape,
      tools: typeof toolsSize === "number" && Number.isFinite(toolsSize)
        ? clampDockSize("tools", toolsSize)
        : DEFAULT_WORKSTATION_DOCK_LAYOUT.sizes.tools,
    },
  };
}

export function moveDockPanel(
  layout: WorkstationDockLayout,
  panel: "tools",
  target: ToolsDockPosition,
): WorkstationDockLayout;
export function moveDockPanel(
  layout: WorkstationDockLayout,
  panel: "tape",
  target: TapeDockPosition,
): WorkstationDockLayout;
export function moveDockPanel(
  layout: WorkstationDockLayout,
  panel: DockPanelId,
  target: DockPosition,
): WorkstationDockLayout {
  if (panel === "tools") {
    if (!isToolsPosition(target) || layout.positions.tools === target) return layout;
    return { ...layout, positions: { ...layout.positions, tools: target } };
  }
  if (!isTapePosition(target) || layout.positions.tape === target) return layout;
  return { ...layout, positions: { ...layout.positions, tape: target } };
}
