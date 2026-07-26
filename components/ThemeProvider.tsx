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
  ...props
}: ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>
}
