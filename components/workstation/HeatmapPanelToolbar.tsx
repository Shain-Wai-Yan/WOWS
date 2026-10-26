"use client";

import type { ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export const heatmapSelect = "h-6 min-w-0 rounded border border-hairline bg-surface-1 px-1.5 text-[10px] font-medium text-text-primary outline-blue-500";

export default function HeatmapPanelToolbar({ primary, search, onSearch, children, summary, trailing, filterLabel, onClearFilter }: {
  primary: ReactNode; search: string; onSearch: (value: string) => void; children: ReactNode; summary: string;
  trailing?: ReactNode;
  filterLabel?: string | null;
  onClearFilter?: () => void;
}) {
  return <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-hairline bg-surface-1 px-2">
    {primary}
    {filterLabel && <button type="button" onClick={onClearFilter} aria-label={`Clear ${filterLabel} filter`} title={`Show all sectors (clear ${filterLabel})`} className="flex h-6 min-w-0 max-w-28 shrink items-center gap-1 rounded border border-blue-500/30 bg-blue-500/5 px-1.5 text-[10px] text-blue-500"><span className="truncate">{filterLabel}</span><X className="h-3 w-3 shrink-0" /></button>}
    <span className="min-w-0 flex-1 truncate text-[9px] text-text-muted" title={summary}>{summary}</span>
    {trailing}
    <Popover><PopoverTrigger asChild><button type="button" aria-label="Search heatmap" title="Find a symbol" className="grid h-6 w-6 shrink-0 place-items-center rounded text-text-muted hover:bg-surface-3"><Search className="h-3.5 w-3.5" /></button></PopoverTrigger><PopoverContent align="end" className="w-64 bg-surface-1 p-3"><label className="text-[11px] font-medium">Find a symbol<input autoFocus value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Symbol or company…" className="mt-2 h-8 w-full rounded border border-hairline bg-surface-0 px-2 text-xs" /></label></PopoverContent></Popover>
    <Popover><PopoverTrigger asChild><button type="button" aria-label="Heatmap display options" title="Display options" className="grid h-6 w-6 shrink-0 place-items-center rounded text-text-muted hover:bg-surface-3"><SlidersHorizontal className="h-3.5 w-3.5" /></button></PopoverTrigger><PopoverContent align="end" className="w-64 space-y-3 bg-surface-1 p-3 text-xs"><p className="font-semibold">Heatmap display</p>{children}<p className="border-t border-hairline pt-2 text-[10px] leading-relaxed text-text-muted">Small panels show fewer assets in a flat map for readability. Expand the panel to show the selected universe and grouping.</p></PopoverContent></Popover>
  </div>;
}
