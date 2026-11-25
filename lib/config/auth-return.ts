import { getSafeInternalRedirect } from "./visitor-gate.ts";

export type InstrumentAction = "paper-trade" | "watchlist" | "alert";

export function parseInstrumentAction(value: string | null): InstrumentAction | null {
  return value === "paper-trade" || value === "watchlist" || value === "alert" ? value : null;
}

export function signInHref(returnTo: string | null | undefined) {
  const target = getSafeInternalRedirect(returnTo, "");
  return target ? `/sign-in?redirect=${encodeURIComponent(target)}` : "/sign-in";
}

export function instrumentActionReturn(pathname: string, action: InstrumentAction) {
  const path = getSafeInternalRedirect(pathname, "").split(/[?#]/, 1)[0];
  return /^\/(stocks|crypto)\/[^/]+$/.test(path) ? `${path}?action=${action}` : path;
}
