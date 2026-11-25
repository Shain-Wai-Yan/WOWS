"use client";

import { useEffect, useState } from "react";
import { Sparkles, Crosshair, LayoutList } from "lucide-react";
import DisplayOptionGroup from "@/components/DisplayOptionGroup";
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

  return (
    <DisplayOptionGroup
      label="Interface style"
      value={mounted ? style : undefined}
      onChange={setStyle}
      options={STYLE_OPTIONS}
      full={variant === "full"}
      className={className}
    />
  );
}
