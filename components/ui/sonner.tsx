"use client"

import { Toaster as Sonner, ToasterProps } from "sonner"

/**
 * The app renders dark-only (`<html class="dark">`), so the toaster is pinned
 * to dark. It previously read `useTheme()` with no ThemeProvider mounted,
 * which resolved to "system" and produced light toasts on a light-mode OS.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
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
