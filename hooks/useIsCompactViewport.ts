"use client"

import { useEffect, useState } from "react"

/** Matches Tailwind's `sm` breakpoint (40rem), i.e. "narrower than a tablet". */
const COMPACT_QUERY = "(max-width: 39.999rem)"

/**
 * `true` on phone-width viewports, or `null` until it is known.
 *
 * Like `useResolvedTheme`, this returns `null` on the server and the first client
 * render. Callers that pass the value into a third-party widget's construction
 * options need to wait for it rather than guess, because getting it wrong means
 * building the widget and then tearing the whole thing down a tick later.
 *
 * Reacts to viewport changes so an orientation flip or a desktop window resize
 * re-evaluates, which matters because the value feeds a widget's fixed
 * construction-time feature set.
 */
export default function useIsCompactViewport(): boolean | null {
  const [compact, setCompact] = useState<boolean | null>(null)

  useEffect(() => {
    const mql = window.matchMedia(COMPACT_QUERY)
    const sync = () => setCompact(mql.matches)
    sync()
    mql.addEventListener("change", sync)
    return () => mql.removeEventListener("change", sync)
  }, [])

  return compact
}
