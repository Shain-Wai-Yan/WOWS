"use client"

import { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import type { ResolvedTheme } from "@/lib/widget-theme"

/**
 * The concrete light/dark currently applied, or `null` until it is known.
 *
 * next-themes cannot report a resolved theme during SSR or the first client
 * render — "system" depends on a media query, and an explicit choice lives in
 * localStorage. Callers that paint with CSS don't care (the `.dark` class on
 * <html> handles them before first paint), but anything that has to pass a
 * concrete colour to JavaScript does: guessing means building a TradingView
 * widget in the wrong theme and then tearing down and refetching the whole
 * iframe a tick later. `null` lets those callers wait one frame instead.
 */
export default function useResolvedTheme(): ResolvedTheme | null {
  const { resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  if (!mounted) return null
  return resolvedTheme === "light" ? "light" : "dark"
}
