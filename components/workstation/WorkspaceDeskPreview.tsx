import { panelDefinition, type PanelLayout } from "@/lib/workstation/panel-layout";

/** A lightweight schematic of the actual desk; no live tools or requests in previews. */
export default function WorkspaceDeskPreview({ layout }: { layout: PanelLayout }) {
  return <div aria-hidden="true" className="mb-3 flex h-20 gap-1 overflow-hidden rounded-md border border-hairline bg-surface-0 p-1">
    {layout.columns.map((column) => <div key={column.id} className="flex min-w-0 flex-col gap-1" style={{ flex: column.size }}>
      {column.cells.map((cell) => <div key={cell.id} className="flex min-h-0 flex-col overflow-hidden rounded-sm border border-blue-500/15 bg-blue-500/[.035]" style={{ flex: cell.size }}>
        <div className="flex h-2.5 shrink-0 items-end gap-0.5 border-b border-blue-500/10 px-1">{cell.panes.map((pane) => <span key={pane.id} className={`h-1 w-4 max-w-[25%] rounded-t-sm ${pane.id === cell.active ? "bg-blue-500/50" : "bg-blue-500/15"}`} />)}</div>
        <span className="my-auto truncate px-1 py-0.5 text-[8px] text-text-muted">{panelDefinition(cell.panes.find((pane) => pane.id === cell.active)!.type).label}</span>
      </div>)}
    </div>)}
  </div>;
}
