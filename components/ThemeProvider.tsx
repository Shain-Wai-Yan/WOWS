"use client"

import { ThemeProvider as NextThemesProvider } from "next-themes"
import type { ComponentProps } from "react"

/**
 * Thin client boundary around next-themes so the root layout can stay a server
 * component.
 *
 * Configuration lives at the call site in `app/layout.tsx`; the only thing
 * fixed here is the module boundary.
 */
export default function ThemeProvider({
  children,
  scriptProps,
  ...props
}: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      {...props}
      scriptProps={{
        ...scriptProps,
        // next-themes emits its anti-flash initializer from this Client
        // Component. React 19 warns when an executable script is produced by a
        // client render, and scripts inserted during a soft render would not
        // execute anyway. Keep it executable in the server HTML for the first
        // paint, then inert during hydration or a client remount.
        type: typeof window === "undefined" ? "text/javascript" : "text/plain",
      }}
    >
      {children}
    </NextThemesProvider>
  )
}
