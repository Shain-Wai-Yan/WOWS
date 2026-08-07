"use client"

import { useEffect, useState } from "react"

/**
 * Matches Tailwind's `lg` breakpoint (64rem / 1024px).
 *
 * Deliberately `lg` rather than the `sm` used by `useIsCompactViewport`. That
 * one asks "is this a phone", which is the right question for a full-bleed
 * layout and the wrong one for splitting a chart into a grid: a 768px tablet is
 * not a phone, and four charts on it are still four charts nobody can read. The
 * multi-chart grid is a desktop feature, so it is gated on desktop width.
 */
const DESKTOP_QUERY = "(min-width: 64rem)"

/**
 * `true` on desktop-width viewports, or `null` until it is known.
 *
 * Returns `null` on the server and the first client render, matching
 * `useResolvedTheme` and `useIsCompactViewport`, so callers hold off rather
 * than guessing and then correcting.
 *
 * Tracks the viewport for the life of the component rather than sampling once.
 * That matters here: a grid built at desktop width and then dragged narrow —
 * or a tablet rotated to portrait — has to collapse back to a single chart, and
 * a one-shot read at mount would leave eight unreadable charts on screen.
 */
export default function useIsDesktopViewport(): boolean | null {
  const [desktop, setDesktop] = useState<boolean | null>(null)

  useEffect(() => {
    const mql = window.matchMedia(DESKTOP_QUERY)
    const sync = () => setDesktop(mql.matches)
    sync()
    mql.addEventListener("change", sync)
    return () => mql.removeEventListener("change", sync)
  }, [])

  return desktop
}
