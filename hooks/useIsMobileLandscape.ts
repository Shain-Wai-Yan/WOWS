"use client";

import { useEffect, useState } from "react";

const MOBILE_LANDSCAPE_QUERY = "(orientation: landscape) and (max-height: 550px) and (max-width: 1023px)";

/**
 * Returns true when the viewport is in a small landscape orientation AND the
 * device has at least one coarse/touch input — i.e. a small landscape viewport
 * on a touch/coarse-pointer-capable device.
 *
 * Uses `any-pointer: coarse` (not `pointer: coarse`) so a tablet with a mouse
 * connected is still detected: `any-pointer` checks all available inputs, while
 * `pointer` only checks the primary one. The CSS utilities use the exact same
 * predicate so component state and responsive layout cannot disagree.
 */
export default function useIsMobileLandscape(): boolean {
  const [isMobileLandscape, setIsMobileLandscape] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;

    const landscapeMql = window.matchMedia(MOBILE_LANDSCAPE_QUERY);
    const coarseMql = window.matchMedia("(any-pointer: coarse)");

    const sync = () => {
      setIsMobileLandscape(landscapeMql.matches && coarseMql.matches);
    };

    sync();
    landscapeMql.addEventListener("change", sync);
    coarseMql.addEventListener("change", sync);
    // No explicit resize/orientationchange needed: both MQL instances fire
    // their own "change" events when orientation or viewport dimensions shift.

    return () => {
      landscapeMql.removeEventListener("change", sync);
      coarseMql.removeEventListener("change", sync);
    };
  }, []);

  return isMobileLandscape;
}
