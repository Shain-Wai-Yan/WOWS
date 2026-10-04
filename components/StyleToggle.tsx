"use client";

import { useEffect, useState } from "react";
import { Sparkles, Crosshair, LayoutList } from "lucide-react";
import { cn } from "@/lib/utils";
import { useInterfaceStyle, type InterfaceStyle } from "@/hooks/useInterfaceStyle";

const STYLE_OPTIONS = [
  {
    value: "tactile" as InterfaceStyle,
    label: "Tactile",
    description: "Tactile — Physical console with soft 3D depth & bevels",
    Icon: Sparkles,
  },
  {
    value: "tactical" as InterfaceStyle,
    label: "Tactical",
    description: "Tactical — High-contrast dark ink framing & HUD corner reticles",
    Icon: Crosshair,
  },
  {
    value: "standard" as InterfaceStyle,
    label: "Standard",
    description: "Standard — Clean, flat & minimalist pro financial terminal",
    Icon: LayoutList,
  },
] as const;

type Props = {
  /**
   * `compact` — icon-only for the desktop header.
   * `full`    — icon with label for mobile drawer / settings sheets.
   */
  variant?: "compact" | "full";
  className?: string;
};

export default function StyleToggle({ variant = "compact", className }: Props) {
  const { style, setStyle } = useInterfaceStyle();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const full = variant === "full";

  return (
    <div
      role="radiogroup"
      aria-label="Interface style"
      className={cn(
        "inline-flex items-center gap-1 rounded-xl neu-inset-sm p-1",
        full && "w-full",
        className
      )}
    >
      {STYLE_OPTIONS.map(({ value, label, description, Icon }) => {
        const active = mounted && style === value;

        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={full ? undefined : description}
            title={description}
            onClick={() => setStyle(value)}
            className={cn(
              "flex items-center justify-center rounded-lg transition-all cursor-pointer",
              full ? "flex-1 gap-2 px-3 py-2 text-sm font-medium" : "h-7 w-7",
              active
                ? "neu-convex text-accent-ink font-semibold shadow-xs"
                : "text-zinc-500 hover:text-gray-100"
            )}
          >
            <Icon className={cn("shrink-0", full ? "h-4 w-4" : "h-3.5 w-3.5")} />
            {full && (
              <span className="truncate">{label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
