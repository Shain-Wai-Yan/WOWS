"use client";

import { ChevronDown, Paintbrush } from "lucide-react";
import StyleToggle from "@/components/StyleToggle";
import { useInterfaceStyle } from "@/hooks/useInterfaceStyle";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export default function WorkspaceStylePicker() {
  const { style } = useInterfaceStyle();
  return <Popover><PopoverTrigger asChild>
    <button type="button" className="mr-1 inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-hairline bg-surface-1 px-2 text-[11px] font-medium text-text-muted hover:bg-surface-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-blue-500" aria-label="Interface style" title={`Interface style: ${style}`}>
      <Paintbrush className="h-3.5 w-3.5" /><span>Style</span><ChevronDown className="h-3 w-3" />
    </button>
  </PopoverTrigger><PopoverContent align="end" className="w-[min(360px,calc(100vw-1.5rem))] rounded-lg border-hairline bg-surface-1 p-2 text-text-primary">
    <p className="mb-2 px-1 text-xs font-medium text-text-secondary">Interface Style</p>
    <StyleToggle variant="full" className="rounded-lg [&_[role=radio]]:px-2 [&_[role=radio]]:text-xs" />
  </PopoverContent></Popover>;
}
