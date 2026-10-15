"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import {
  VISITOR_GATE_STORAGE_KEY,
  VISITOR_GATE_LEADER_KEY,
  VISITOR_GATE_CHANNEL_NAME,
  VISITOR_GATE_LOCK_NAME,
  GUEST_SESSION_MAX_AGE_MS,
  getVisitorGateLimitSeconds,
  isEligibleTerminalRoute,
  isGateDebugAllowed,
  isPageReloadNavigation,
  isVisitorSessionExpiredByTTL,
  calculateWallClockElapsed,
  parseStoredVisitorState,
  type VisitorGatePersistedState,
} from "@/lib/config/visitor-gate";

interface UseVisitorGateOptions {
  isAuthenticated: boolean;
  authPending?: boolean;
  hydrated: boolean;
}

export interface UseVisitorGateReturn {
  isGated: boolean;
  isExpired: boolean;
  accumulatedSeconds: number;
  limitSeconds: number;
  isLeader: boolean;
}

/**
 * Generates a unique tab ID for lease-based leadership coordination.
 */
function createTabId(): string {
  return `tab_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`;
}

/**
 * Detects whether the current navigation was a page reload (F5, Cmd+R, Cmd+Shift+R).
 */
function isPageReload(): boolean {
  if (typeof window === "undefined" || typeof performance === "undefined") return false;
  return isPageReloadNavigation(
    performance.getEntriesByType("navigation"),
    "navigation" in performance
      ? (performance as unknown as { navigation?: { type: number } }).navigation ?? null
      : null
  );
}

/**
 * Tracks whether the reload reset has already been processed for this browser document session.
 * Prevents client-side SPA navigation between layout boundaries (e.g., from (root) to (workstation))
 * from continually resetting the timer on every component remount.
 */
let reloadResetHandled = false;

export function useVisitorGate({
  isAuthenticated,
  authPending = false,
  hydrated,
}: UseVisitorGateOptions): UseVisitorGateReturn {
  const pathname = usePathname();
  const isCurrentRouteEligible = isEligibleTerminalRoute(pathname);
  const limitSeconds = getVisitorGateLimitSeconds();

  const [accumulatedSeconds, setAccumulatedSeconds] = useState<number>(0);
  const [isExpired, setIsExpired] = useState<boolean>(false);
  const [isLeader, setIsLeader] = useState<boolean>(false);

  const isLeaderRef = useRef<boolean>(false);
  const setLeadership = useCallback((leader: boolean) => {
    isLeaderRef.current = leader;
    setIsLeader(leader);
  }, []);

  const tabIdRef = useRef<string>("");
  if (!tabIdRef.current) {
    tabIdRef.current = createTabId();
  }

  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const lockAbortControllerRef = useRef<AbortController | null>(null);

  const startedAtRef = useRef<number | null>(null);
  const isExpiredRef = useRef<boolean>(false);

  // Synchronize state from localStorage with session freshness check
  const syncFromStorage = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(VISITOR_GATE_STORAGE_KEY);
      const parsed = parseStoredVisitorState(raw);
      if (parsed) {
        // If the stored state is older than max age, it belongs to a past session -> reset!
        if (isVisitorSessionExpiredByTTL(parsed.updatedAt, GUEST_SESSION_MAX_AGE_MS)) {
          localStorage.removeItem(VISITOR_GATE_STORAGE_KEY);
          startedAtRef.current = null;
          setAccumulatedSeconds(0);
          setIsExpired(false);
          isExpiredRef.current = false;
          return;
        }

        const sessionStarted =
          parsed.startedAt ?? (parsed.updatedAt - parsed.accumulatedSeconds * 1000);
        startedAtRef.current = sessionStarted;

        // Compute wall-clock elapsed time (counts continuously even when user was idle or tab in background)
        const { elapsedSeconds, isExpired: expired } = calculateWallClockElapsed(
          sessionStarted,
          limitSeconds
        );

        setAccumulatedSeconds(elapsedSeconds);
        const finalExpired = parsed.isExpired || expired;
        setIsExpired(finalExpired);
        isExpiredRef.current = finalExpired;
      }
    } catch {
      // Storage access disabled or blocked
    }
  }, [limitSeconds]);

  // Persist updated state to localStorage and broadcast to peer tabs
  const persistState = useCallback(
    (seconds: number, expired: boolean) => {
      if (typeof window === "undefined") return;
      const state: VisitorGatePersistedState = {
        version: 1,
        startedAt: startedAtRef.current ?? Date.now() - seconds * 1000,
        accumulatedSeconds: Math.round(seconds * 10) / 10,
        isExpired: expired,
        updatedAt: Date.now(),
      };
      try {
        localStorage.setItem(VISITOR_GATE_STORAGE_KEY, JSON.stringify(state));
      } catch {
        // quota exceeded or private mode
      }

      // Notify peer tabs via BroadcastChannel
      if (broadcastChannelRef.current) {
        try {
          broadcastChannelRef.current.postMessage({
            type: "UPDATE_STATE",
            startedAt: state.startedAt,
            accumulatedSeconds: state.accumulatedSeconds,
            isExpired: state.isExpired,
            senderTabId: tabIdRef.current,
          });
        } catch {
          // Channel closed
        }
      }
    },
    []
  );

  // Initialize BroadcastChannel and storage listeners
  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;

    // 1. BroadcastChannel support
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(VISITOR_GATE_CHANNEL_NAME);
      broadcastChannelRef.current = channel;
      channel.onmessage = (event) => {
        if (event.data?.type === "UPDATE_STATE") {
          if (typeof event.data.startedAt === "number") {
            startedAtRef.current = event.data.startedAt;
          }
          setAccumulatedSeconds(event.data.accumulatedSeconds);
          if (event.data.isExpired) {
            setIsExpired(true);
            isExpiredRef.current = true;
          }
        } else if (event.data?.type === "RESET_STATE") {
          startedAtRef.current = null;
          setAccumulatedSeconds(0);
          setIsExpired(false);
          isExpiredRef.current = false;
        }
      };
    }

    const resetVisitorSession = () => {
      try {
        localStorage.removeItem(VISITOR_GATE_STORAGE_KEY);
        localStorage.removeItem(VISITOR_GATE_LEADER_KEY);
      } catch {
        // Ignore
      }
      startedAtRef.current = null;
      setAccumulatedSeconds(0);
      setIsExpired(false);
      isExpiredRef.current = false;

      if (broadcastChannelRef.current) {
        try {
          broadcastChannelRef.current.postMessage({ type: "RESET_STATE" });
        } catch {
          // Channel closed
        }
      }
    };

    // 2. Check if the page was reloaded (F5, Cmd+R, Cmd+Shift+R).
    // In TradingView-style soft gate, a page reload resets the active session so the visitor can browse again.
    // Guarded by reloadResetHandled to prevent client-side SPA route transitions between layouts
    // from repeatedly resetting allowance on remount.
    let reloaded = false;
    if (!reloadResetHandled) {
      reloadResetHandled = true;
      reloaded = isPageReload();
    }

    if (reloaded) {
      resetVisitorSession();
    } else {
      syncFromStorage();
    }

    // Check debug trigger in development/staging
    if (isGateDebugAllowed()) {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("gate_debug") === "open" || urlParams.get("gate") === "open") {
        setIsExpired(true);
        isExpiredRef.current = true;
        persistState(limitSeconds, true);
      } else if (
        urlParams.get("gate_debug") === "reset" ||
        urlParams.get("gate") === "reset" ||
        urlParams.get("reset_gate") === "1"
      ) {
        resetVisitorSession();
      }

      (window as unknown as {
        __WOWS_TRIGGER_VISITOR_GATE__?: () => void;
        __WOWS_RESET_VISITOR_GATE__?: () => void;
      }).__WOWS_TRIGGER_VISITOR_GATE__ = () => {
        setIsExpired(true);
        isExpiredRef.current = true;
        persistState(limitSeconds, true);
      };

      (window as unknown as {
        __WOWS_TRIGGER_VISITOR_GATE__?: () => void;
        __WOWS_RESET_VISITOR_GATE__?: () => void;
      }).__WOWS_RESET_VISITOR_GATE__ = () => {
        reloadResetHandled = false;
        resetVisitorSession();
      };
    }

    // Storage event for cross-origin or cross-tab synchronization
    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key === VISITOR_GATE_STORAGE_KEY) {
        if (!event.newValue) {
          startedAtRef.current = null;
          setAccumulatedSeconds(0);
          setIsExpired(false);
          isExpiredRef.current = false;
          return;
        }
        const parsed = parseStoredVisitorState(event.newValue);
        if (parsed) {
          if (parsed.startedAt) {
            startedAtRef.current = parsed.startedAt;
          }
          setAccumulatedSeconds(parsed.accumulatedSeconds);
          const finalExpired = parsed.isExpired || parsed.accumulatedSeconds >= limitSeconds;
          setIsExpired(finalExpired);
          isExpiredRef.current = finalExpired;
        }
      }
    };
    window.addEventListener("storage", handleStorageEvent);

    return () => {
      window.removeEventListener("storage", handleStorageEvent);
      if (broadcastChannelRef.current) {
        broadcastChannelRef.current.close();
        broadcastChannelRef.current = null;
      }
    };
  }, [hydrated, syncFromStorage, persistState, limitSeconds]);

  // Continuous Wall-Clock Countdown & Leadership Coordination
  useEffect(() => {
    if (!hydrated || isAuthenticated || isExpired) {
      setLeadership(false);
      return;
    }

    if (!isCurrentRouteEligible) {
      setLeadership(false);
      return;
    }

    let isRunning = true;
    let timerInterval: ReturnType<typeof setInterval> | null = null;
    let leaseInterval: ReturnType<typeof setInterval> | null = null;

    // Evaluates real-world wall clock elapsed time.
    // Counts continuously regardless of user idle state or tab backgrounding.
    const evaluateWallClock = (): boolean => {
      if (!isRunning || isExpiredRef.current) return true;

      if (!startedAtRef.current) {
        startedAtRef.current = Date.now();
        persistState(0, false);
      }

      const { elapsedSeconds, isExpired: expired } = calculateWallClockElapsed(
        startedAtRef.current,
        limitSeconds
      );

      setAccumulatedSeconds(elapsedSeconds);

      if (expired) {
        isExpiredRef.current = true;
        setIsExpired(true);
        persistState(elapsedSeconds, true);
        return true;
      }

      return false;
    };

    const startTicking = () => {
      if (timerInterval) return;
      if (evaluateWallClock()) return;

      timerInterval = setInterval(() => {
        if (!isRunning) return;
        const expired = evaluateWallClock();
        if (expired) {
          if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
          }
        } else if (isLeaderRef.current && startedAtRef.current) {
          // Leader tab periodically updates storage
          const { elapsedSeconds } = calculateWallClockElapsed(startedAtRef.current, limitSeconds);
          if (Math.floor(elapsedSeconds) % 2 === 0) {
            persistState(elapsedSeconds, false);
          }
        }
      }, 1000);
    };

    const stopTicking = () => {
      if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
      }
    };

    // Immediate check on tab visibility or window focus changes:
    // If the user was on another tab / window or idle, switching back immediately updates to real elapsed time!
    const handleVisibilityOrFocus = () => {
      if (!isRunning || isExpiredRef.current) return;
      evaluateWallClock();
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);
    window.addEventListener("blur", handleVisibilityOrFocus);

    // Web Locks API coordination for clean single-leader storage persistence
    const acquireLock = () => {
      if (!isRunning || typeof navigator === "undefined" || !("locks" in navigator)) return;
      if (lockAbortControllerRef.current) return;

      const abortController = new AbortController();
      lockAbortControllerRef.current = abortController;

      navigator.locks
        .request(
          VISITOR_GATE_LOCK_NAME,
          { signal: abortController.signal },
          async (lock) => {
            if (!lock || !isRunning || abortController.signal.aborted) {
              setLeadership(false);
              return;
            }

            setLeadership(true);
            startTicking();

            return new Promise<void>((resolve) => {
              abortController.signal.addEventListener("abort", () => {
                stopTicking();
                setLeadership(false);
                resolve();
              });
            });
          }
        )
        .catch(() => {
          setLeadership(false);
        });
    };

    const releaseLock = () => {
      if (lockAbortControllerRef.current) {
        lockAbortControllerRef.current.abort();
        lockAbortControllerRef.current = null;
      }
      stopTicking();
      setLeadership(false);
    };

    // Heartbeat lease fallback
    const claimOrRenewLease = () => {
      if (!isRunning) return;
      const now = Date.now();
      try {
        const rawLease = localStorage.getItem(VISITOR_GATE_LEADER_KEY);
        let currentLeader: { tabId: string; expiresAt: number } | null = null;
        if (rawLease) {
          currentLeader = JSON.parse(rawLease);
        }

        if (
          !currentLeader ||
          currentLeader.expiresAt < now ||
          currentLeader.tabId === tabIdRef.current
        ) {
          localStorage.setItem(
            VISITOR_GATE_LEADER_KEY,
            JSON.stringify({ tabId: tabIdRef.current, expiresAt: now + 3500 })
          );
          if (!isLeaderRef.current) {
            setLeadership(true);
            startTicking();
          }
        }
      } catch {
        if (!isLeaderRef.current) {
          setLeadership(true);
          startTicking();
        }
      }
    };

    // Coordination kickoff
    if (typeof navigator !== "undefined" && "locks" in navigator) {
      acquireLock();
    } else {
      claimOrRenewLease();
      leaseInterval = setInterval(claimOrRenewLease, 1500);
    }

    // Always start continuous ticker for the current tab
    startTicking();

    return () => {
      isRunning = false;
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      window.removeEventListener("blur", handleVisibilityOrFocus);
      if (leaseInterval) clearInterval(leaseInterval);
      releaseLock();
    };
  }, [
    hydrated,
    isAuthenticated,
    isExpired,
    isCurrentRouteEligible,
    limitSeconds,
    persistState,
    setLeadership,
  ]);

  // An active soft gate is presented ONLY when:
  // 1. App is hydrated
  // 2. Auth check is resolved (not pending)
  // 3. User is not authenticated
  // 4. Active allowance has expired
  // 5. Current page is an eligible terminal route (not an exempt marketing or auth page)
  const isGated =
    hydrated &&
    !authPending &&
    !isAuthenticated &&
    isExpired &&
    isCurrentRouteEligible;

  return {
    isGated,
    isExpired,
    accumulatedSeconds,
    limitSeconds,
    isLeader,
  };
}
