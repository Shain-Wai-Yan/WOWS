"use client";

import { useState } from "react";
import { identifyLogo, instrumentLogoUrl, runtimeLogoUrl, staticLogoUrl } from "@/lib/symbol-logo";

type LogoAttemptState = "loading" | "loaded" | "unavailable";

export function useInstrumentLogo(symbol: string, type?: string, logoUrl?: string) {
  const primaryUrl = instrumentLogoUrl(symbol, type, logoUrl);
  const fallbackUrl = staticLogoUrl(symbol, type) ? runtimeLogoUrl(symbol, type, logoUrl) : undefined;
  const [attempt, setAttempt] = useState<{
    primaryUrl: string;
    currentUrl: string;
    state: LogoAttemptState;
  }>();

  const activeAttempt = attempt?.primaryUrl === primaryUrl ? attempt : undefined;
  const currentUrl = activeAttempt?.currentUrl ?? primaryUrl;
  const status: LogoAttemptState = !symbol && !logoUrl
    ? "unavailable"
    : activeAttempt
      ? activeAttempt.state
      : "loading";

  return {
    src: status === "unavailable" ? undefined : currentUrl,
    assetType: identifyLogo(symbol, type).type,
    status,
    onLoad: () => setAttempt((current) =>
      current?.primaryUrl === primaryUrl && current.currentUrl === currentUrl && current.state === "loaded"
        ? current
        : { primaryUrl, currentUrl, state: "loaded" }
    ),
    onError: () => setAttempt((current) => {
      const activeUrl = current?.primaryUrl === primaryUrl ? current.currentUrl : primaryUrl;
      if (fallbackUrl && activeUrl !== fallbackUrl) {
        return { primaryUrl, currentUrl: fallbackUrl, state: "loading" };
      }
      return { primaryUrl, currentUrl: activeUrl, state: "unavailable" };
    }),
  };
}
