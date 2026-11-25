"use client";

import { useRef } from "react";
import { Close as PopoverClose } from "@radix-ui/react-popover";
import { SlidersHorizontal, X } from "lucide-react";
import StyleToggle from "@/components/StyleToggle";
import ThemeToggle from "@/components/ThemeToggle";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export default function HeaderDisplaySettings() {
  const content = useRef<HTMLDivElement>(null);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Display settings" title="Display settings" className="hidden size-9 shrink-0 place-items-center rounded-lg text-text-secondary hover:bg-surface-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink data-[state=open]:bg-surface-2 data-[state=open]:text-accent-ink lg:grid">
          <SlidersHorizontal className="size-[17px]" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={10}
        collisionPadding={12}
        aria-label="Display settings"
        ref={content}
        tabIndex={-1}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          content.current?.focus({ preventScroll: true });
        }}
        className="w-88 max-w-[calc(100vw-1.5rem)] rounded-xl border-hairline-strong bg-surface-1 p-0 text-text-primary shadow-elev-overlay motion-reduce:animate-none!"
      >
        <div className="border-b border-hairline px-4 py-3 pr-12">
          <h2 className="text-sm leading-6 font-semibold">Display settings</h2>
        </div>
        <div className="grid gap-3.5 px-4 pt-3 pb-4">
          <div className="min-w-0">
            <h3 className="mb-1.5 text-xs font-medium text-text-secondary">Appearance</h3>
            <ThemeToggle variant="full" />
          </div>
          <div className="min-w-0">
            <h3 className="mb-1.5 text-xs font-medium text-text-secondary">Interface style</h3>
            <StyleToggle variant="full" />
          </div>
        </div>
        <PopoverClose type="button" aria-label="Close display settings" className="absolute top-2 right-2 grid size-8 place-items-center rounded-lg text-text-muted hover:bg-surface-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink">
          <X className="size-4" aria-hidden />
        </PopoverClose>
      </PopoverContent>
    </Popover>
  );
}
