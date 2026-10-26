"use client";

import { Check, LayoutGrid, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { PANEL_CATALOG, type SavedDesk, type WorkspacePanelType } from "@/lib/workstation/panel-layout";
import WorkspacePanelIcon from "./WorkspacePanelIcon";

export interface WorkspaceCommand { id: string; label: string; keywords?: string; shortcut?: string; disabled?: boolean; run: () => void }

export default function WorkspaceCommandPalette({ onClose, present, onPanel, commands, desks, onDesk }: {
  onClose: () => void;
  present: WorkspacePanelType[];
  onPanel: (type: WorkspacePanelType) => void;
  commands: WorkspaceCommand[];
  desks: SavedDesk[];
  onDesk: (desk: SavedDesk) => void;
}) {
  const execute = (run: () => void) => { onClose(); run(); };
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl" showCloseButton={false}>
      <DialogTitle className="sr-only">Workspace commands</DialogTitle>
      <DialogDescription className="sr-only">Find panels, switch desks and manage your workspace. Use the arrow keys and Enter to select.</DialogDescription>
      <Command className="bg-surface-1 text-text-primary">
        <CommandInput autoFocus placeholder="Find a tool, desk or command…" aria-label="Search workspace commands" className="text-sm" />
        <CommandList className="max-h-[min(440px,65dvh)] p-1">
          <CommandEmpty>No tools or commands found.</CommandEmpty>
          {[true, false].map((onDesk) => <CommandGroup key={String(onDesk)} heading={onDesk ? "On your desk" : "Add a tool"}>
            {PANEL_CATALOG.filter((item) => present.includes(item.type) === onDesk).map((item) => <CommandItem key={item.type} value={`${item.label} ${item.category} ${item.description}`} onSelect={() => execute(() => onPanel(item.type))} className="gap-3 py-2 text-xs">
              <WorkspacePanelIcon type={item.type} className="h-4 w-4 text-blue-500" /><span className="min-w-0 flex-1"><span className="block font-medium">{item.label}</span><span className="block truncate text-[10px] text-text-muted">{item.description}</span></span>{onDesk && <Check className="h-3 w-3 text-blue-500" />}
            </CommandItem>)}
          </CommandGroup>)}
          <CommandSeparator />
          <CommandGroup heading="Workspace">
            {commands.map((command) => <CommandItem key={command.id} value={`${command.label} ${command.keywords ?? ""}`} disabled={command.disabled} onSelect={() => execute(command.run)} className="py-2 text-xs"><Search className="h-3.5 w-3.5 text-text-muted" />{command.label}{command.shortcut && <kbd className="ml-auto text-[10px] text-text-muted">{command.shortcut}</kbd>}</CommandItem>)}
          </CommandGroup>
          {desks.length > 0 && <CommandGroup heading="Saved desks">{desks.map((desk) => <CommandItem key={desk.id} value={`Load desk ${desk.name}`} onSelect={() => execute(() => onDesk(desk))} className="py-2 text-xs"><LayoutGrid className="h-4 w-4 text-blue-500" />{desk.name}</CommandItem>)}</CommandGroup>}
        </CommandList>
        <div className="flex gap-4 border-t border-hairline px-3 py-2 text-[10px] text-text-muted"><span>↑↓ Navigate</span><span>↵ Open</span><span className="ml-auto">Esc Close · Alt+K</span></div>
      </Command>
    </DialogContent>
  </Dialog>;
}
