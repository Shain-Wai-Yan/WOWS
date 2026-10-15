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
    trimmed.startsWith("/\\") ||
    trimmed.includes("://") ||
    trimmed.toLowerCase().startsWith("/api/")
  ) {
    return fallback;
  }

  return trimmed;
}

export interface VisitorGatePersistedState {
  version: 1;
  accumulatedSeconds: number;
  isExpired: boolean;
  updatedAt: number;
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
      data.version === 1 &&
      typeof data.accumulatedSeconds === "number" &&
      !Number.isNaN(data.accumulatedSeconds) &&
      data.accumulatedSeconds >= 0 &&
      typeof data.isExpired === "boolean" &&
      typeof data.updatedAt === "number"
    ) {
      return data as VisitorGatePersistedState;
    }
  } catch {
    // Malformed JSON
  }
  return null;
}
