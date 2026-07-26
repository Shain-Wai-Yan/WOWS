"use client"

import { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import { Monitor, Moon, Sun } from "lucide-react"
import { cn } from "@/lib/utils"

const OPTIONS = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "system", label: "System", Icon: Monitor },
  { value: "dark", label: "Dark", Icon: Moon },
] as const

type Props = {
  /**
   * `compact` — icons only, sized for the app header.
   * `full`    — icons with labels, filling the width of the mobile nav sheet.
   */
  variant?: "compact" | "full"
  className?: string
}

/**
 * Three-state control rather than a two-state switch: with a plain toggle
 * there is no way back to "follow the OS" once you have touched it, and no way
 * to tell whether the current dark theme is a choice or just the OS leaking
 * through.
 */
export default function ThemeToggle({ variant = "compact", className }: Props) {
  const { theme, setTheme } = useTheme()

  // `theme` is undefined until next-themes has read localStorage on the client.
  // Rendering the real control during SSR would mark the wrong segment active
  // and then correct itself, so hold back the *state* until mounted while still
  // reserving the exact final size — no layout shift, no wrong-looking flash.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const full = variant === "full"

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg border border-hairline bg-surface-2 p-0.5",
        full && "w-full",
        className
      )}
    >
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = mounted && theme === value
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            // The visible label is an icon in compact mode, so the accessible
            // name has to come from here.
            aria-label={full ? undefined : `${label} theme`}
            title={full ? undefined : `${label} theme`}
            onClick={() => setTheme(value)}
            className={cn(
              "flex items-center justify-center rounded-md transition-colors",
              full ? "flex-1 gap-2 px-3 py-2 text-sm font-medium" : "h-7 w-7",
              active
                ? "bg-surface-1 text-gray-100 shadow-elev-1"
                : "text-gray-500 hover:text-gray-100"
            )}
          >
            <Icon className={cn("shrink-0", full ? "h-4 w-4" : "h-3.5 w-3.5")} />
            {full && label}
          </button>
        )
      })}
    </div>
  )
}
