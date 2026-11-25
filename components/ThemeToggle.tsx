"use client"

import { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import { Monitor, Moon, Sun } from "lucide-react"
import DisplayOptionGroup from "@/components/DisplayOptionGroup"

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

  return (
    <DisplayOptionGroup
      label="Colour theme"
      value={mounted ? OPTIONS.find((option) => option.value === theme)?.value : undefined}
      onChange={setTheme}
      options={OPTIONS}
      full={variant === "full"}
      className={className}
    />
  )
}
