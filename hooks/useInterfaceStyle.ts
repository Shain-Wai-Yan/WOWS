"use client";

import { useSyncExternalStore, useCallback } from "react";

export type InterfaceStyle = "tactile" | "tactical" | "standard";

export const INTERFACE_STYLE_STORAGE_KEY = "wows-interface-style";
export const INTERFACE_STYLE_EVENT = "wows-style-change";

function getSnapshot(): InterfaceStyle {
  if (typeof window === "undefined") return "tactile";
  const attr = document.documentElement.getAttribute("data-style") as InterfaceStyle;
  if (attr === "tactical" || attr === "standard" || attr === "tactile") return attr;
  try {
    const val = localStorage.getItem(INTERFACE_STYLE_STORAGE_KEY) as InterfaceStyle;
    if (val === "tactical" || val === "standard" || val === "tactile") return val;
    const cookieMatch = document.cookie.match(new RegExp(`(?:^|; )${INTERFACE_STYLE_STORAGE_KEY}=([^;]*)`));
    if (cookieMatch) {
      const cookieVal = decodeURIComponent(cookieMatch[1]) as InterfaceStyle;
      if (cookieVal === "tactical" || cookieVal === "standard" || cookieVal === "tactile") return cookieVal;
    }
  } catch {}
  return "tactile";
}

function getServerSnapshot(): InterfaceStyle {
  return "tactile";
}

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const onStorage = (e: StorageEvent) => {
    if (e.key === INTERFACE_STYLE_STORAGE_KEY) {
      const val = e.newValue as InterfaceStyle;
      const newStyle: InterfaceStyle = (val === "tactical" || val === "standard") ? val : "tactile";
      document.documentElement.setAttribute("data-style", newStyle);
      callback();
    }
  };

  const onCustomEvent = () => {
    callback();
  };

  window.addEventListener("storage", onStorage);
  window.addEventListener(INTERFACE_STYLE_EVENT, onCustomEvent);

  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(INTERFACE_STYLE_EVENT, onCustomEvent);
  };
}

/**
 * Hook to manage WOWS Interface Style (Tactile vs Tactical vs Standard).
 * Synchronized across components and browser tabs using useSyncExternalStore.
 */
export function useInterfaceStyle() {
  const style = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setStyle = useCallback((nextStyle: InterfaceStyle) => {
    try {
      localStorage.setItem(INTERFACE_STYLE_STORAGE_KEY, nextStyle);
      document.cookie = `${INTERFACE_STYLE_STORAGE_KEY}=${nextStyle}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {}
    document.documentElement.setAttribute("data-style", nextStyle);
    window.dispatchEvent(new Event(INTERFACE_STYLE_EVENT));
  }, []);

  return {
    style,
    setStyle,
    isTactile: style === "tactile",
    isTactical: style === "tactical",
    isStandard: style === "standard",
  };
}
