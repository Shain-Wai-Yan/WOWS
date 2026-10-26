"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const OverlayContainerContext = createContext<HTMLElement | undefined>(undefined);

/** Native fullscreen only paints descendants of its element, including portals. */
export function OverlayContainerProvider({ children }: { children: ReactNode }) {
  const [container, setContainer] = useState<HTMLElement>();
  useEffect(() => {
    const sync = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const element = doc.fullscreenElement ?? doc.webkitFullscreenElement;
      setContainer(element instanceof HTMLElement ? element : undefined);
    };
    sync();
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, []);
  return <OverlayContainerContext.Provider value={container}>{children}</OverlayContainerContext.Provider>;
}

export function useOverlayContainer() {
  return useContext(OverlayContainerContext);
}
