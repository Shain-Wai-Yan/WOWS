"use client";

import { useState } from "react";
import { identifyLogo, instrumentLogoUrl } from "@/lib/symbol-logo";

export function useInstrumentLogo(symbol: string, type?: string, logoUrl?: string) {
  const url = instrumentLogoUrl(symbol, type, logoUrl);
  const [attempt, setAttempt] = useState<{ url: string; state: "loaded" | "unavailable" }>();
  const status = !symbol && !logoUrl ? "unavailable" : attempt?.url === url ? attempt.state : "loading";

  return {
    src: status === "unavailable" ? undefined : url,
    assetType: identifyLogo(symbol, type).type,
    status,
    onLoad: () => setAttempt((current) => current?.url === url && current.state === "loaded" ? current : { url, state: "loaded" }),
    onError: () => setAttempt({ url, state: "unavailable" }),
  };
}
