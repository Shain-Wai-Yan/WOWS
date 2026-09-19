"use client";

import { useEffect, useState } from "react";

const MOBILE_LANDSCAPE_QUERY = "(orientation: landscape) and (max-height: 550px) and (max-width: 1023px)";

/**
 * Detects whether the user is on a mobile device in landscape orientation (rotated horizontally).
 * Used by the workstation and charts to maximize vertical canvas space and position toolbars
 * on the right edge.
 */
export default function useIsMobileLandscape(): boolean {
  const [isMobileLandscape, setIsMobileLandscape] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;

    const mql = window.matchMedia(MOBILE_LANDSCAPE_QUERY);
    const sync = () => setIsMobileLandscape(mql.matches);

    sync();
    mql.addEventListener("change", sync);
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", sync);

    return () => {
      mql.removeEventListener("change", sync);
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
    };
  }, []);

  return isMobileLandscape;
}
