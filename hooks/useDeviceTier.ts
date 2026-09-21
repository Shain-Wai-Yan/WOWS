"use client"

import { useEffect, useState } from "react"

/**
 * The most chart panes this machine should be asked to drive at once.
 *
 * Each pane in the grid is a separate charting-library widget in its own
 * iframe, with its own series, its own bar subscription and its own share of
 * every animation frame. That is a real cost per pane, and it is why the ceiling
 * is a property of the device rather than a fixed number: eight charts is a
 * terminal on a workstation and a stalled tab on a netbook.
 *
 * `1` is a meaningful value — it means this machine should not split at all, and
 * the grid controls are hidden rather than offered and then disappointing.
 *
 * This is a ceiling, not the opening count. The grid opens at
 * `DEFAULT_PANES` (or fewer, when the visitor has fewer symbols), and the
 * ceiling is how far the visitor may raise it by hand. Once a layout is shown,
 * it stays under the visitor's control: startup work, a busy network response,
 * or a temporary dropped frame must never silently replace their layout.
 */
export type PaneCeiling = 1 | 4 | 6 | 8

/** Where the grid opens when the device allows a split at all. */
export const DEFAULT_PANES = 4

/** Used when `navigator` reports nothing — see `readCeiling`. */
const ASSUMED = 4

/**
 * Deliberately not persisted.
 *
 * `lib/tv-embed-availability.ts` documents at length what caching a positive
 * capability verdict costs: the tab records "this works", the situation changes
 * underneath it, and nothing is left that can ever disagree. A stored "this
 * device is fast" has exactly that shape — it would survive into a session
 * where the machine is busy, on battery, or driving an external display.
 * Re-deriving it costs two property reads per page load.
 */
export function paneCeilingFor(
  reportedCores: number | undefined,
  reportedMemory: number | undefined,
): PaneCeiling {
  const cores = reportedCores ?? ASSUMED
  // Chromium-only, quantised to powers of two and capped at 8 by the spec, so
  // a 64GB workstation also reports 8. Safari and Firefox omit it entirely;
  // absence must not penalise capable Macs by pretending they only have 4GB.
  if (reportedMemory === undefined) {
    if (cores >= 8) return 8
    return cores >= 4 ? 4 : 1
  }

  const memory = reportedMemory

  // Below four cores, splitting is not a feature worth offering. Two charts on
  // a machine like this are two bad charts, so the grid stays single and the
  // controls stay hidden.
  if (cores < 4 || memory < 2) return 1

  if (cores >= 8 && memory >= 8) return 8
  if (cores >= 8 || memory >= 8) return 6
  return 4
}

function readCeiling(): PaneCeiling {
  return paneCeilingFor(
    navigator.hardwareConcurrency,
    (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  )
}

/**
 * The pane ceiling for this device, or `null` until it is known.
 *
 * Returns `null` on the server and the first client render, matching
 * `useResolvedTheme` and `useIsCompactViewport`. Callers wait for it rather than
 * guessing: it decides how many widgets get built, and correcting it afterwards
 * means tearing down charts that were just created.
 */
export default function useDeviceTier(): PaneCeiling | null {
  const [ceiling, setCeiling] = useState<PaneCeiling | null>(null)

  useEffect(() => {
    setCeiling(readCeiling())
  }, [])

  return ceiling
}
