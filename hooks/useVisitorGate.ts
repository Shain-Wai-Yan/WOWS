"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import {
  VISITOR_GATE_STORAGE_KEY,
  VISITOR_GATE_LEADER_KEY,
  VISITOR_GATE_CHANNEL_NAME,
  VISITOR_GATE_LOCK_NAME,
  getVisitorGateLimitSeconds,
  isEligibleTerminalRoute,
  isGateDebugAllowed,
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

export function useVisitorGate({
  isAuthenticated,
  authPending = false,
  hydrated,
}: UseVisitorGateOptions): UseVisitorGateReturn {
  const pathname = usePathname();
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

  // Synchronize state from localStorage
  const syncFromStorage = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(VISITOR_GATE_STORAGE_KEY);
      const parsed = parseStoredVisitorState(raw);
      if (parsed) {
        setAccumulatedSeconds(parsed.accumulatedSeconds);
        if (parsed.isExpired || parsed.accumulatedSeconds >= limitSeconds) {
          setIsExpired(true);
        }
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

    // Check debug trigger in development/staging
    if (isGateDebugAllowed()) {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("gate_debug") === "open") {
        setIsExpired(true);
        persistState(limitSeconds, true);
      }
      (window as unknown as { __WOWS_TRIGGER_VISITOR_GATE__?: () => void }).__WOWS_TRIGGER_VISITOR_GATE__ = () => {
        setIsExpired(true);
        persistState(limitSeconds, true);
      };
    }

    syncFromStorage();

    // BroadcastChannel support
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(VISITOR_GATE_CHANNEL_NAME);
      broadcastChannelRef.current = channel;
      channel.onmessage = (event) => {
        if (event.data?.type === "UPDATE_STATE") {
          setAccumulatedSeconds(event.data.accumulatedSeconds);
          if (event.data.isExpired) {
            setIsExpired(true);
          }
        }
      };
    }

    // Storage event for cross-origin or cross-tab synchronization
    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key === VISITOR_GATE_STORAGE_KEY && event.newValue) {
        const parsed = parseStoredVisitorState(event.newValue);
        if (parsed) {
          setAccumulatedSeconds(parsed.accumulatedSeconds);
          if (parsed.isExpired || parsed.accumulatedSeconds >= limitSeconds) {
            setIsExpired(true);
          }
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

  // Leadership & Active Timer Tick
  useEffect(() => {
    if (!hydrated || isAuthenticated || isExpired) {
      setLeadership(false);
      return;
    }

    const isCurrentRouteEligible = isEligibleTerminalRoute(pathname);
    if (!isCurrentRouteEligible) {
      setLeadership(false);
      return;
    }

    let isRunning = true;
    let timerInterval: ReturnType<typeof setInterval> | null = null;
    let leaseInterval: ReturnType<typeof setInterval> | null = null;
    let lastMono = performance.now();

    const startTicking = () => {
      if (timerInterval) return;
      lastMono = performance.now();
      timerInterval = setInterval(() => {
        if (!isRunning || !isLeaderRef.current) return;

        // Verify active foreground and route conditions
        if (
          document.visibilityState !== "visible" ||
          !isEligibleTerminalRoute(pathname)
        ) {
          lastMono = performance.now();
          return;
        }

        const nowMono = performance.now();
        const deltaSec = Math.min(Math.max((nowMono - lastMono) / 1000, 0), 2.0);
        lastMono = nowMono;

        setAccumulatedSeconds((prev) => {
          const next = prev + deltaSec;
          if (next >= limitSeconds) {
            setIsExpired(true);
            persistState(next, true);
            if (timerInterval) clearInterval(timerInterval);
            return next;
          }
          // Batch persist every full second
          if (Math.floor(next) !== Math.floor(prev)) {
            persistState(next, false);
          }
          return next;
        });
      }, 1000);
    };

    const stopTicking = () => {
      if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
      }
    };

    // Web Locks API coordination
    const acquireLock = () => {
      if (!isRunning || typeof navigator === "undefined" || !("locks" in navigator)) return;
      if (lockAbortControllerRef.current) return; // Already requested or holding

      const abortController = new AbortController();
      lockAbortControllerRef.current = abortController;

      // Notice: Do NOT pass { ifAvailable: true }.
      // Allowing requests to queue ensures smooth, instantaneous handover when
      // another active leader tab closes, background hides, or navigates away.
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

            // Hold lock until aborted by route exit, unmount, or tab backgrounding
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
          // Lock aborted or cancelled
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

    // Fallback: Heartbeat lease coordination in localStorage (for environments without Web Locks)
    const claimOrRenewLease = () => {
      if (!isRunning) return;
      if (document.visibilityState !== "visible") {
        if (isLeaderRef.current) {
          setLeadership(false);
          stopTicking();
        }
        return;
      }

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
          // Claim or renew lease
          localStorage.setItem(
            VISITOR_GATE_LEADER_KEY,
            JSON.stringify({ tabId: tabIdRef.current, expiresAt: now + 3500 })
          );
          if (!isLeaderRef.current) {
            setLeadership(true);
            startTicking();
          }
        } else {
          if (isLeaderRef.current) {
            setLeadership(false);
            stopTicking();
          }
        }
      } catch {
        // Fallback single tab
        if (!isLeaderRef.current) {
          setLeadership(true);
          startTicking();
        }
      }
    };

    // Tab visibility handling:
    // When a tab becomes hidden, it yields leadership so a visible tab immediately leads.
    // When it becomes visible, it acquires or queues for leadership.
    const handleVisibilityChange = () => {
      if (!isRunning) return;
      if (document.visibilityState === "visible") {
        lastMono = performance.now();
        if (typeof navigator !== "undefined" && "locks" in navigator) {
          acquireLock();
        } else {
          claimOrRenewLease();
        }
      } else {
        if (typeof navigator !== "undefined" && "locks" in navigator) {
          releaseLock();
        } else {
          if (isLeaderRef.current) {
            setLeadership(false);
            stopTicking();
          }
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Initial coordination kickoff
    if (document.visibilityState === "visible") {
      if (typeof navigator !== "undefined" && "locks" in navigator) {
        acquireLock();
      } else {
        claimOrRenewLease();
        leaseInterval = setInterval(claimOrRenewLease, 1500);
      }
    } else {
      if (typeof navigator === "undefined" || !("locks" in navigator)) {
        leaseInterval = setInterval(claimOrRenewLease, 1500);
      }
    }

    return () => {
      isRunning = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (leaseInterval) clearInterval(leaseInterval);
      releaseLock();
    };
  }, [
    hydrated,
    isAuthenticated,
    isExpired,
    pathname,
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
    isEligibleTerminalRoute(pathname);

  return {
    isGated,
    isExpired,
    accumulatedSeconds,
    limitSeconds,
    isLeader,
  };
}
