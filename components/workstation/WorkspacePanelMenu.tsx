"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Columns2, Ellipsis, Maximize2, Minimize2, Replace, Rows2, X } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuPortal, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MAX_COLUMNS, MAX_ROWS, panelDefinition, type PanelLayout, type Placement, type WorkspaceCell, type WorkspacePane } from "@/lib/workstation/panel-layout";

export default function WorkspacePanelMenu({ cell, layout, locked, focused, onReplace, onFocus, onClose, onMove, onReorder, className }: {
  cell: WorkspaceCell; layout: PanelLayout; locked: boolean; focused: boolean; className: string;
  onReplace: () => void; onFocus: () => void; onClose: () => void;
  onMove: (pane: WorkspacePane, target: string, placement: Placement) => void;
  onReorder: (direction: -1 | 1) => void;
}) {
  const pane = cell.panes.find((item) => item.id === cell.active)!;
  const index = cell.panes.indexOf(pane);
  const column = layout.columns.find((col) => col.cells.some((item) => item.id === cell.id))!;
  const single = layout.columns.reduce((sum, col) => sum + col.cells.reduce((n, row) => n + row.panes.length, 0), 0) === 1;
  return <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className={className} aria-label={`Options for ${panelDefinition(pane.type).label}`} title="Panel options"><Ellipsis className="h-3.5 w-3.5" /></button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-56 [&_[role=menuitem]]:text-xs">
      <DropdownMenuLabel className="text-[10px] text-text-muted">{panelDefinition(pane.type).label}{locked ? " · Layout locked" : ""}</DropdownMenuLabel>
      <DropdownMenuItem onSelect={onFocus}>{focused ? <Minimize2 /> : <Maximize2 />}{focused ? "Restore panel size" : "Focus panel"}</DropdownMenuItem>
      <DropdownMenuItem disabled={locked} onSelect={onReplace}><Replace />Replace panel…</DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem disabled={locked || index === 0} onSelect={() => onReorder(-1)}><ArrowLeft />Move tab earlier</DropdownMenuItem>
      <DropdownMenuItem disabled={locked || index === cell.panes.length - 1} onSelect={() => onReorder(1)}><ArrowRight />Move tab later</DropdownMenuItem>
      <DropdownMenuSub><DropdownMenuSubTrigger disabled={locked || cell.panes.length < 2} className="gap-2 text-xs"><Columns2 className="h-4 w-4" />Detach tab</DropdownMenuSubTrigger><DropdownMenuPortal><DropdownMenuSubContent className="[&_[role=menuitem]]:text-xs">
        <DropdownMenuItem disabled={layout.columns.length >= MAX_COLUMNS} onSelect={() => onMove(pane, cell.id, "left")}><ArrowLeft />Column to the left</DropdownMenuItem>
        <DropdownMenuItem disabled={layout.columns.length >= MAX_COLUMNS} onSelect={() => onMove(pane, cell.id, "right")}><ArrowRight />Column to the right</DropdownMenuItem>
        <DropdownMenuItem disabled={column.cells.length >= MAX_ROWS} onSelect={() => onMove(pane, cell.id, "above")}><ArrowUp />Row above</DropdownMenuItem>
        <DropdownMenuItem disabled={column.cells.length >= MAX_ROWS} onSelect={() => onMove(pane, cell.id, "below")}><ArrowDown />Row below</DropdownMenuItem>
      </DropdownMenuSubContent></DropdownMenuPortal></DropdownMenuSub>
      <DropdownMenuSub><DropdownMenuSubTrigger disabled={locked || layout.columns.every((col) => col.cells.every((item) => item.id === cell.id))} className="gap-2 text-xs"><Rows2 className="h-4 w-4" />Move to group</DropdownMenuSubTrigger><DropdownMenuPortal><DropdownMenuSubContent className="max-w-64 [&_[role=menuitem]]:text-xs">
        {layout.columns.flatMap((col, c) => col.cells.map((target, r) => target.id !== cell.id && <DropdownMenuItem key={target.id} onSelect={() => onMove(pane, target.id, "tab")}><span className="truncate">{c + 1}.{r + 1} · {panelDefinition(target.panes.find((item) => item.id === target.active)!.type).label}</span></DropdownMenuItem>))}
      </DropdownMenuSubContent></DropdownMenuPortal></DropdownMenuSub>
      <DropdownMenuSeparator />
      <DropdownMenuItem disabled={locked || single} onSelect={onClose}><X />Close panel</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
