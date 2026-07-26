"use client"

import { Toaster as Sonner, ToasterProps } from "sonner"
import { useTheme } from "next-themes"

/**
 * Follows the app theme. `resolvedTheme` (not `theme`) is what we want: it
 * collapses "system" down to the concrete light/dark that is actually applied,
 * whereas sonner has no notion of "system" and would fall back to light.
 *
 * The --normal-* variables below point at the shadcn popover tokens, so the
 * toast surface flips with everything else and only `theme` needs wiring here.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme } = useTheme()

  return (
    <Sonner
      theme={resolvedTheme === "light" ? "light" : "dark"}
      className="toaster group"
      // Top-center keeps toasts clear of the bottom input bars (AI Analyst,
      // order ticket) and the iOS home indicator. Offsets clear the notch and
      // the sticky app header.
      position="top-center"
      offset={{ top: "calc(4.5rem + env(safe-area-inset-top))" }}
      mobileOffset={{ top: "calc(4rem + env(safe-area-inset-top))", left: "1rem", right: "1rem" }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
