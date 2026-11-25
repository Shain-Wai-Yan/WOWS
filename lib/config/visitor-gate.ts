/**
 * Configuration and helpers for the WOWS Anonymous Visitor Soft Gate.
 *
 * Governs active terminal allowance, route eligibility scoping, cross-tab
 * synchronization keys, and safe return redirects.
 */

export const VISITOR_GATE_DEFAULT_LIMIT_SECONDS = 300; // 5 minutes

export const VISITOR_GATE_STORAGE_KEY = "wows_guest_session_v1";
export const VISITOR_GATE_LEADER_KEY = "wows_guest_timer_leader_v1";
export const VISITOR_GATE_CHANNEL_NAME = "wows_visitor_gate_channel";
export const VISITOR_GATE_LOCK_NAME = "wows_visitor_timer_lease";
export const GUEST_SESSION_MAX_AGE_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Evaluates whether a persisted visitor session timestamp has exceeded the maximum session TTL.
 */
export function isVisitorSessionExpiredByTTL(
  updatedAt: number,
  maxAgeMs: number = GUEST_SESSION_MAX_AGE_MS,
  now: number = Date.now()
): boolean {
  if (
    typeof updatedAt !== "number" ||
    !Number.isFinite(updatedAt) ||
    updatedAt <= 0 ||
    updatedAt > now + 60_000
  ) {
    return true;
  }
  return now - updatedAt > maxAgeMs;
}

/**
 * Pure helper detecting whether a navigation entry represents a browser reload.
 */
export function isPageReloadNavigation(
  navEntries?: PerformanceEntryList | null,
  legacyNav?: { type: number } | null
): boolean {
  try {
    if (navEntries && navEntries.length > 0) {
      return (navEntries[0] as PerformanceNavigationTiming).type === "reload";
    }
    if (legacyNav && typeof legacyNav.type === "number") {
      return legacyNav.type === 1;
    }
  } catch {
    // Ignore
  }
  return false;
}

/** Returns the active session limit in seconds (configurable via env). */
export function getVisitorGateLimitSeconds(): number {
  const envVal = process.env.NEXT_PUBLIC_VISITOR_GATE_LIMIT_SECONDS;
  if (envVal) {
    const parsed = parseInt(envVal, 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return VISITOR_GATE_DEFAULT_LIMIT_SECONDS;
}

/**
 * Checks whether debug hooks (query parameters, window triggers) are allowed.
 * Strictly limited to development or explicit authorized staging environments.
 */
export function isGateDebugAllowed(): boolean {
  return (
    process.env.NODE_ENV === "development" ||
    process.env.NEXT_PUBLIC_ENABLE_GATE_DEBUG === "true"
  );
}

/**
 * Prefix routes that constitute the core WOWS trading terminal, macroeconomic,
 * and market exploration experience where anonymous usage consumes allowance.
 */
export const ELIGIBLE_TERMINAL_ROUTE_PREFIXES = [
  "/workstation",
  "/dashboard",
  "/markets",
  "/charts",
  "/stocks",
  "/crypto",
  "/crypto-dashboard",
  "/economy",
  "/calendar",
  "/compare",
  "/ai-analyst",
  "/search",
  "/trader",
] as const;

/**
 * Routes that must remain fully accessible without consuming the allowance
 * or presenting the gate.
 */
export const EXEMPT_ROUTE_PREFIXES = [
  "/sign-in",
  "/sign-up",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
  "/about",
  "/blogs",
  "/data-sources",
  "/glossary",
  "/paper-trading",
  "/terms",
  "/privacy",
  "/cookie-policy",
  "/unsubscribe",
] as const;

/**
 * Determines if a given pathname belongs to the eligible terminal discovery experience.
 * Note: The landing page "/" is public marketing for guests and is deliberately exempt.
 */
export function isEligibleTerminalRoute(pathname: string): boolean {
  if (!pathname || pathname === "/") return false;
  const clean = pathname.split("?")[0].split("#")[0];

  // Explicit exemption check takes priority
  for (const exempt of EXEMPT_ROUTE_PREFIXES) {
    if (clean === exempt || clean.startsWith(exempt + "/")) {
      return false;
    }
  }

  // Check eligible prefixes
  for (const eligible of ELIGIBLE_TERMINAL_ROUTE_PREFIXES) {
    if (clean === eligible || clean.startsWith(eligible + "/")) {
      return true;
    }
  }

  return false;
}

/**
 * Validates and sanitizes internal redirect destinations to prevent open-redirect exploits.
 * Must start with a single "/" and never with "//" or contain protocols.
 */
export function getSafeInternalRedirect(
  targetUrl: string | null | undefined,
  fallback: string = "/workstation"
): string {
  if (!targetUrl || typeof targetUrl !== "string") return fallback;
  const trimmed = targetUrl.trim();

  // Disallow external protocols, scheme-relative URLs, and path traversal tricks
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    /[\\\u0000-\u001f\u007f]/.test(trimmed) ||
    trimmed.includes("://") ||
    trimmed.length > 2_048
  ) {
    return fallback;
  }

  const base = "https://wows.invalid";
  const url = new URL(trimmed, base);
  const path = url.pathname.toLowerCase();
  if (url.origin !== base || path.startsWith("//") ||
      path === "/api" || path.startsWith("/api/")) return fallback;
  return url.pathname + url.search + url.hash;
}

export interface VisitorGatePersistedState {
  version: 1;
  startedAt?: number;
  accumulatedSeconds: number;
  isExpired: boolean;
  updatedAt: number;
}

/**
 * Calculates current accumulated seconds and expired status based on wall-clock elapsed time.
 * Counts continuously regardless of user idle state or whether the tab was backgrounded/hidden.
 */
export function calculateWallClockElapsed(
  startedAt: number,
  limitSeconds: number,
  now: number = Date.now()
): { elapsedSeconds: number; isExpired: boolean } {
  if (typeof startedAt !== "number" || !Number.isFinite(startedAt) || startedAt <= 0) {
    return { elapsedSeconds: 0, isExpired: false };
  }
  const validLimit =
    typeof limitSeconds === "number" && Number.isFinite(limitSeconds) && limitSeconds > 0
      ? limitSeconds
      : VISITOR_GATE_DEFAULT_LIMIT_SECONDS;

  const elapsedSeconds = Math.max(0, (now - startedAt) / 1000);
  return {
    elapsedSeconds: Math.round(elapsedSeconds * 10) / 10,
    isExpired: elapsedSeconds >= validLimit,
  };
}

/**
 * Validates and parses the stored session state from localStorage.
 * Returns null if the stored payload is corrupted or invalid.
 */
export function parseStoredVisitorState(raw: string | null): VisitorGatePersistedState | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (
      typeof data === "object" &&
      data !== null &&
      !Array.isArray(data) &&
      data.version === 1 &&
      typeof data.accumulatedSeconds === "number" &&
      Number.isFinite(data.accumulatedSeconds) &&
      data.accumulatedSeconds >= 0 &&
      typeof data.isExpired === "boolean" &&
      typeof data.updatedAt === "number" &&
      Number.isFinite(data.updatedAt) &&
      data.updatedAt > 0 &&
      (data.startedAt === undefined ||
        (typeof data.startedAt === "number" &&
          Number.isFinite(data.startedAt) &&
          data.startedAt > 0))
    ) {
      return data as VisitorGatePersistedState;
    }
  } catch {
    // Malformed JSON
  }
  return null;
}
