"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export default function DisplayOptionGroup<T extends string>({ label, value, onChange, options, full, className }: {
  label: string;
  value?: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string; description?: string; Icon: LucideIcon }[];
  full: boolean;
  className?: string;
}) {
  return (
    <RadioGroup.Root
      aria-label={label}
      orientation="horizontal"
      value={value ?? ""}
      onValueChange={(next) => onChange(next as T)}
      className={cn(
        "gap-1 rounded-lg border border-hairline bg-surface-2 p-1",
        full ? "@container grid w-full grid-cols-3" : "inline-flex items-center",
        className,
      )}
    >
      {options.map(({ value: option, Icon, label: name, description }) => (
        <RadioGroup.Item
          key={option}
          type="button"
          value={option}
          aria-label={full ? undefined : description ?? `${name} theme`}
          title={description ?? (full ? undefined : name)}
          className={cn(
            "flex min-w-0 cursor-pointer items-center justify-center rounded-md border border-transparent text-text-secondary transition-colors hover:bg-surface-3 hover:text-text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-ink data-[state=checked]:border-hairline-strong data-[state=checked]:bg-surface-1 data-[state=checked]:text-accent-ink data-[state=checked]:shadow-xs",
            full ? "min-h-10 gap-1.5 px-1.5 text-sm font-medium @max-[18rem]:flex-col @max-[18rem]:gap-0.5 @max-[18rem]:py-1" : "size-7",
          )}
        >
          <Icon className={full ? "size-4 shrink-0" : "size-3.5 shrink-0"} aria-hidden />
          {full && <span className="whitespace-nowrap">{name}</span>}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
