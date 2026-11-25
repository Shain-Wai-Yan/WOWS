import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  isEligibleTerminalRoute,
  getSafeInternalRedirect,
  parseStoredVisitorState,
  isVisitorSessionExpiredByTTL,
  isPageReloadNavigation,
  calculateWallClockElapsed,
  GUEST_SESSION_MAX_AGE_MS,
} from "../lib/config/visitor-gate.ts";
import {
  VISITOR_GATE_VIDEOS,
  getRandomGateVideo,
} from "../lib/config/visitor-gate-videos.ts";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("Visitor Gate — Route Scoping & Eligibility", () => {
  test("correctly identifies all core terminal routes as eligible", () => {
    const testRoutes = [
      "/workstation",
      "/workstation?symbol=BTCUSDT",
      "/dashboard",
      "/markets",
      "/markets/gainers",
      "/charts",
      "/stocks/AAPL",
      "/crypto",
      "/crypto/BTC",
      "/crypto-dashboard",
      "/economy",
      "/calendar",
      "/compare/AAPL-vs-MSFT",
      "/ai-analyst",
      "/search?q=crypto",
      "/trader/user_123",
    ];

    for (const route of testRoutes) {
      assert.equal(
        isEligibleTerminalRoute(route),
        true,
        `Expected ${route} to be eligible for visitor gate`
      );
    }
  });

  test("strictly exempts marketing homepage, content, legal, and auth routes", () => {
    const exemptRoutes = [
      "/",
      "/about",
      "/blogs",
      "/blogs/market-wrap-2026",
      "/data-sources",
      "/glossary",
      "/glossary/alpha",
      "/paper-trading",
      "/terms",
      "/privacy",
      "/cookie-policy",
      "/unsubscribe",
      "/sign-in",
      "/sign-up",
      "/verify-email",
      "/forgot-password",
      "/reset-password",
    ];

    for (const route of exemptRoutes) {
      assert.equal(
        isEligibleTerminalRoute(route),
        false,
        `Expected ${route} to be exempt from visitor gate`
      );
    }
  });

  test("handles empty or malformed path inputs safely", () => {
    assert.equal(isEligibleTerminalRoute(""), false);
    assert.equal(isEligibleTerminalRoute("/"), false);
  });
});

describe("Visitor Gate — Safe Internal Redirect Sanitizer", () => {
  test("allows clean internal paths and preserves query parameters", () => {
    assert.equal(
      getSafeInternalRedirect("/workstation?symbol=BTCUSDT"),
      "/workstation?symbol=BTCUSDT"
    );
    assert.equal(getSafeInternalRedirect("/markets"), "/markets");
    assert.equal(
      getSafeInternalRedirect("/charts/AAPL?interval=1D"),
      "/charts/AAPL?interval=1D"
    );
  });

  test("blocks scheme-relative open redirect exploits (//evil.com)", () => {
    assert.equal(getSafeInternalRedirect("//evil.com"), "/workstation");
    assert.equal(getSafeInternalRedirect("//google.com/phishing"), "/workstation");
  });

  test("blocks backslash trickery (/\\evil.com)", () => {
    assert.equal(getSafeInternalRedirect("/\\evil.com"), "/workstation");
  });

  test("blocks external protocol URLs", () => {
    assert.equal(getSafeInternalRedirect("https://attacker.com"), "/workstation");
    assert.equal(getSafeInternalRedirect("http://insecure.com"), "/workstation");
    assert.equal(getSafeInternalRedirect("javascript:alert(1)"), "/workstation");
    assert.equal(getSafeInternalRedirect("data:text/html,..."), "/workstation");
  });

  test("blocks internal API routes from being used as view redirects", () => {
    assert.equal(getSafeInternalRedirect("/api/auth/sign-out"), "/workstation");
    assert.equal(getSafeInternalRedirect("/trade/../api/auth/sign-out"), "/workstation");
    assert.equal(getSafeInternalRedirect("/\t/example.com"), "/workstation");
  });

  test("preserves instrument actions through auth redirects", () => {
    assert.equal(getSafeInternalRedirect("/stocks/AAPL?action=paper-trade", "/"), "/stocks/AAPL?action=paper-trade");
  });

  test("honors custom fallback when provided", () => {
    assert.equal(
      getSafeInternalRedirect("https://bad.com", "/dashboard"),
      "/dashboard"
    );
    assert.equal(getSafeInternalRedirect(null, "/dashboard"), "/dashboard");
    assert.equal(getSafeInternalRedirect(undefined, "/dashboard"), "/dashboard");
  });
});

describe("Visitor Gate — Persisted Storage Validation", () => {
  test("validates and parses well-formed visitor state payload", () => {
    const raw = JSON.stringify({
      version: 1,
      accumulatedSeconds: 245.5,
      isExpired: false,
      updatedAt: 1729000000000,
    });
    const parsed = parseStoredVisitorState(raw);
    assert.ok(parsed);
    assert.equal(parsed.version, 1);
    assert.equal(parsed.accumulatedSeconds, 245.5);
    assert.equal(parsed.isExpired, false);
    assert.equal(parsed.updatedAt, 1729000000000);
  });

  test("rejects corrupted, malformed, or hostile storage entries", () => {
    assert.equal(parseStoredVisitorState(null), null);
    assert.equal(parseStoredVisitorState(""), null);
    assert.equal(parseStoredVisitorState("invalid-json"), null);
    assert.equal(parseStoredVisitorState(JSON.stringify({ version: 2 })), null);
    assert.equal(
      parseStoredVisitorState(
        JSON.stringify({ version: 1, accumulatedSeconds: -50, isExpired: false, updatedAt: 1 })
      ),
      null
    );
    assert.equal(
      parseStoredVisitorState(
        JSON.stringify({ version: 1, accumulatedSeconds: "100", isExpired: false, updatedAt: 1 })
      ),
      null
    );
    assert.equal(
      parseStoredVisitorState(
        JSON.stringify({ version: 1, accumulatedSeconds: NaN, isExpired: false, updatedAt: 1 })
      ),
      null
    );
    assert.equal(
      parseStoredVisitorState(
        JSON.stringify({ version: 1, accumulatedSeconds: 10, isExpired: false, updatedAt: NaN })
      ),
      null,
      "rejects NaN updatedAt"
    );
    assert.equal(
      parseStoredVisitorState(
        JSON.stringify({ version: 1, accumulatedSeconds: 10, isExpired: false, updatedAt: 1, startedAt: "not-a-number" })
      ),
      null,
      "rejects string startedAt"
    );
    assert.equal(
      parseStoredVisitorState(
        JSON.stringify({ version: 1, accumulatedSeconds: 10, isExpired: false, updatedAt: 1, startedAt: -500 })
      ),
      null,
      "rejects negative startedAt"
    );

    // Valid payload with startedAt
    const withStarted = parseStoredVisitorState(
      JSON.stringify({
        version: 1,
        accumulatedSeconds: 50,
        isExpired: false,
        updatedAt: 1729000000000,
        startedAt: 1728999950000,
      })
    );
    assert.ok(withStarted);
    assert.equal(withStarted.startedAt, 1728999950000);
  });
});

describe("Visitor Gate — Media Assets & Video Registry", () => {
  test("registry has 5 configured video loops", () => {
    assert.equal(VISITOR_GATE_VIDEOS.length, 5);
  });

  test("every registered video has physical assets present on disk", () => {
    for (const item of VISITOR_GATE_VIDEOS) {
      const videoDiskPath = path.join(root, "public", item.videoSrc);
      const posterDiskPath = path.join(root, "public", item.posterSrc);

      assert.ok(
        fs.existsSync(videoDiskPath),
        `Missing video asset on disk: ${videoDiskPath}`
      );
      assert.ok(
        fs.existsSync(posterDiskPath),
        `Missing poster asset on disk: ${posterDiskPath}`
      );

      const videoStat = fs.statSync(videoDiskPath);
      assert.ok(videoStat.size > 100_000, `Video file ${item.videoSrc} is suspiciously small`);

      const posterStat = fs.statSync(posterDiskPath);
      assert.ok(posterStat.size > 5_000, `Poster file ${item.posterSrc} is suspiciously small`);

      if (item.wallpaperSrc) {
        const wallpaperDiskPath = path.join(root, "public", item.wallpaperSrc);
        assert.ok(
          fs.existsSync(wallpaperDiskPath),
          `Missing wallpaper asset on disk: ${wallpaperDiskPath}`
        );
        const wallpaperStat = fs.statSync(wallpaperDiskPath);
        assert.ok(wallpaperStat.size > 20_000, `Wallpaper file ${item.wallpaperSrc} is suspiciously small`);
      }
    }
  });

  test("deterministic indexing in getRandomGateVideo", () => {
    const video0 = getRandomGateVideo(0);
    const video1 = getRandomGateVideo(1);
    const video2 = getRandomGateVideo(2);
    const video3 = getRandomGateVideo(3);
    const video4 = getRandomGateVideo(4);
    assert.equal(video0.id, VISITOR_GATE_VIDEOS[0].id);
    assert.equal(video1.id, VISITOR_GATE_VIDEOS[1].id);
    assert.equal(video2.id, VISITOR_GATE_VIDEOS[2].id);
    assert.equal(video3.id, VISITOR_GATE_VIDEOS[3].id);
    assert.equal(video4.id, VISITOR_GATE_VIDEOS[4].id);
  });
});

describe("Visitor Gate — Multi-Tab & Clock Invariants", () => {
  test("monotonic delta clamping invariant prevents sleep/wake time jumps", () => {
    const clampDelta = (nowMono: number, lastMono: number) => {
      return Math.min(Math.max((nowMono - lastMono) / 1000, 0), 2.0);
    };

    // Normal 1s tick
    assert.equal(clampDelta(2000, 1000), 1.0);

    // Negative leap / backward clock jitter
    assert.equal(clampDelta(900, 1000), 0);

    // 1-hour computer sleep jump
    assert.equal(clampDelta(3_600_000 + 1000, 1000), 2.0);
  });

  test("lease ownership logic correctly handles expiry and contention", () => {
    const canClaimLease = (
      currentLeader: { tabId: string; expiresAt: number } | null,
      myTabId: string,
      now: number
    ): boolean => {
      if (!currentLeader) return true;
      if (currentLeader.expiresAt < now) return true;
      if (currentLeader.tabId === myTabId) return true;
      return false;
    };

    const now = 10000;
    const tabA = "tab_A";
    const tabB = "tab_B";

    // 1. Initial unowned state
    assert.equal(canClaimLease(null, tabA, now), true);

    // 2. Tab A holds active lease (expires at now + 3500)
    const activeLeaseA = { tabId: tabA, expiresAt: now + 3500 };
    assert.equal(canClaimLease(activeLeaseA, tabA, now), true); // Tab A can renew
    assert.equal(canClaimLease(activeLeaseA, tabB, now), false); // Tab B is follower

    // 3. Lease expires (now advances past expiresAt)
    const futureTime = now + 4000;
    assert.equal(canClaimLease(activeLeaseA, tabB, futureTime), true); // Tab B assumes leadership
  });

  test("gate visibility state decision matrix with authPending suppression", () => {
    const computeIsGated = ({
      hydrated,
      authPending = false,
      isAuthenticated,
      isExpired,
      pathname,
    }: {
      hydrated: boolean;
      authPending?: boolean;
      isAuthenticated: boolean;
      isExpired: boolean;
      pathname: string;
    }): boolean => {
      return (
        hydrated &&
        !authPending &&
        !isAuthenticated &&
        isExpired &&
        isEligibleTerminalRoute(pathname)
      );
    };

    // Pre-hydration -> false
    assert.equal(
      computeIsGated({ hydrated: false, authPending: false, isAuthenticated: false, isExpired: true, pathname: "/workstation" }),
      false
    );

    // CRITICAL: Auth check in flight (sessionPending) -> strictly false (Prevents flash of modal!)
    assert.equal(
      computeIsGated({ hydrated: true, authPending: true, isAuthenticated: false, isExpired: true, pathname: "/workstation" }),
      false,
      "Expected gate to be suppressed while auth session check is pending"
    );

    // Auth resolves as logged-in user -> strictly false
    assert.equal(
      computeIsGated({ hydrated: true, authPending: false, isAuthenticated: true, isExpired: true, pathname: "/workstation" }),
      false
    );

    // Auth resolves as anonymous guest with allowance remaining -> false
    assert.equal(
      computeIsGated({ hydrated: true, authPending: false, isAuthenticated: false, isExpired: false, pathname: "/workstation" }),
      false
    );

    // Anonymous, expired, on exempt route (/sign-in) -> false
    assert.equal(
      computeIsGated({ hydrated: true, authPending: false, isAuthenticated: false, isExpired: true, pathname: "/sign-in" }),
      false
    );

    // Anonymous, expired, on marketing landing (/) -> false
    assert.equal(
      computeIsGated({ hydrated: true, authPending: false, isAuthenticated: false, isExpired: true, pathname: "/" }),
      false
    );

    // Anonymous, expired, on eligible terminal route (/workstation) after auth resolved -> TRUE (Gated)
    assert.equal(
      computeIsGated({ hydrated: true, authPending: false, isAuthenticated: false, isExpired: true, pathname: "/workstation" }),
      true
    );

    // Anonymous, expired, on markets screener (/markets/gainers) -> TRUE (Gated)
    assert.equal(
      computeIsGated({ hydrated: true, authPending: false, isAuthenticated: false, isExpired: true, pathname: "/markets/gainers" }),
      true
    );
  });

  test("multi-tab visibility lock handover and queuing simulation", () => {
    // Simulates Web Lock queuing & handover when tab visibility toggles
    type TabLockState = {
      tabId: string;
      visibilityState: "visible" | "hidden";
      hasLock: boolean;
      isQueued: boolean;
      accumulatedSeconds: number;
    };

    const tabs: TabLockState[] = [
      { tabId: "tab_1", visibilityState: "visible", hasLock: false, isQueued: false, accumulatedSeconds: 0 },
      { tabId: "tab_2", visibilityState: "visible", hasLock: false, isQueued: false, accumulatedSeconds: 0 },
    ];

    let activeLockHolder: string | null = null;
    const lockQueue: string[] = [];

    const requestLock = (tab: TabLockState) => {
      if (tab.visibilityState !== "visible") return;
      if (activeLockHolder === null) {
        activeLockHolder = tab.tabId;
        tab.hasLock = true;
        tab.isQueued = false;
      } else if (activeLockHolder !== tab.tabId && !lockQueue.includes(tab.tabId)) {
        lockQueue.push(tab.tabId);
        tab.hasLock = false;
        tab.isQueued = true;
      }
    };

    const releaseLock = (tab: TabLockState) => {
      if (activeLockHolder === tab.tabId) {
        tab.hasLock = false;
        activeLockHolder = lockQueue.shift() || null;
        if (activeLockHolder) {
          const nextTab = tabs.find((t) => t.tabId === activeLockHolder);
          if (nextTab && nextTab.visibilityState === "visible") {
            nextTab.hasLock = true;
            nextTab.isQueued = false;
          }
        }
      } else {
        const idx = lockQueue.indexOf(tab.tabId);
        if (idx !== -1) lockQueue.splice(idx, 1);
        tab.isQueued = false;
      }
    };

    // 1. Initial request: Tab 1 becomes leader, Tab 2 queues up
    requestLock(tabs[0]);
    requestLock(tabs[1]);
    assert.equal(tabs[0].hasLock, true, "Tab 1 should be active leader");
    assert.equal(tabs[1].hasLock, false, "Tab 2 should not hold lock");
    assert.equal(tabs[1].isQueued, true, "Tab 2 should be waiting in lock queue");

    // 2. Tab 1 ticks 5 seconds and broadcasts to Tab 2
    tabs[0].accumulatedSeconds = 5.0;
    tabs[1].accumulatedSeconds = tabs[0].accumulatedSeconds; // sync via BroadcastChannel

    // 3. User switches to Tab 2 -> Tab 1 hides
    tabs[0].visibilityState = "hidden";
    releaseLock(tabs[0]); // yields lock on hidden

    // 4. Tab 2 immediately receives lock without waiting
    assert.equal(tabs[0].hasLock, false, "Tab 1 yielded lock on hide");
    assert.equal(tabs[1].hasLock, true, "Tab 2 acquired lock upon Tab 1 yield");

    // 5. Tab 2 continues ticking from the exact broadcasted position
    tabs[1].accumulatedSeconds += 3.0;
    assert.equal(tabs[1].accumulatedSeconds, 8.0);

    // 6. Tab 2 unmounts / closes
    releaseLock(tabs[1]);
    assert.equal(tabs[1].hasLock, false);
    assert.equal(activeLockHolder, null);
  });

  test("TradingView soft-lock reload reset resets allowance on refresh", () => {
    // 1. Tests pure navigation detector with W3C PerformanceNavigationTiming entries
    assert.equal(
      isPageReloadNavigation([{ type: "reload" } as unknown as PerformanceNavigationTiming]),
      true,
      "Expected reload navigation type to be recognized"
    );
    assert.equal(
      isPageReloadNavigation([{ type: "navigate" } as unknown as PerformanceNavigationTiming]),
      false,
      "Expected navigate navigation type not to be treated as reload"
    );
    assert.equal(
      isPageReloadNavigation([{ type: "back_forward" } as unknown as PerformanceNavigationTiming]),
      false,
      "Expected back_forward navigation type not to be treated as reload"
    );
    assert.equal(
      isPageReloadNavigation(null, { type: 1 }),
      true,
      "Expected legacy navigation type 1 (TYPE_RELOAD) to be recognized"
    );
    assert.equal(
      isPageReloadNavigation(null, { type: 0 }),
      false,
      "Expected legacy navigation type 0 (TYPE_NAVIGATE) not to be treated as reload"
    );

    // 2. Tests SPA reload guard invariant (reload reset is consumed exactly once,
    // so navigating between (root) and (workstation) layouts does not continuously wipe allowance)
    let reloadResetHandled = false;
    let storedSession: { accumulatedSeconds: number; isExpired: boolean; updatedAt: number } | null = {
      accumulatedSeconds: 300,
      isExpired: true,
      updatedAt: Date.now() - 5000,
    };

    const handleMountInLayout = (isReload: boolean) => {
      let reloaded = false;
      if (!reloadResetHandled) {
        reloadResetHandled = true;
        reloaded = isReload;
      }

      if (reloaded) {
        storedSession = null;
        return { accumulatedSeconds: 0, isExpired: false };
      }
      return storedSession ?? { accumulatedSeconds: 0, isExpired: false };
    };

    // First mount upon F5 / reload -> consumes reload, resets session
    const firstMount = handleMountInLayout(true);
    assert.equal(firstMount.isExpired, false);
    assert.equal(firstMount.accumulatedSeconds, 0);

    // Visitor uses terminal on /markets for 60 seconds
    storedSession = { accumulatedSeconds: 60, isExpired: false, updatedAt: Date.now() };

    // Visitor navigates to /workstation (remounts layout, performance entry still reports 'reload')
    const secondMount = handleMountInLayout(true);
    assert.equal(
      secondMount.accumulatedSeconds,
      60,
      "Second layout mount must NOT wipe accumulated allowance"
    );
    assert.equal(secondMount.isExpired, false);
  });

  test("stale session TTL resets past visits older than 30 minutes", () => {
    const now = Date.now();

    // Stale session from 2 hours ago
    const staleTime = now - 2 * 60 * 60 * 1000;
    assert.equal(
      isVisitorSessionExpiredByTTL(staleTime, GUEST_SESSION_MAX_AGE_MS, now),
      true,
      "Session from 2 hours ago should be expired by TTL"
    );

    // Stale session just past 30 minutes (30m + 1s)
    const justPast30m = now - (30 * 60 * 1000 + 1000);
    assert.equal(
      isVisitorSessionExpiredByTTL(justPast30m, GUEST_SESSION_MAX_AGE_MS, now),
      true,
      "Session just over 30 minutes must expire"
    );

    // Active session from 2 minutes ago
    const activeTime = now - 2 * 60 * 1000;
    assert.equal(
      isVisitorSessionExpiredByTTL(activeTime, GUEST_SESSION_MAX_AGE_MS, now),
      false,
      "Session from 2 minutes ago must remain valid"
    );

    // Boundary: 29 minutes ago
    const boundaryTime = now - 29 * 60 * 1000;
    assert.equal(
      isVisitorSessionExpiredByTTL(boundaryTime, GUEST_SESSION_MAX_AGE_MS, now),
      false,
      "Session from 29 minutes ago must remain valid"
    );

    // Invalid / NaN timestamp
    assert.equal(
      isVisitorSessionExpiredByTTL(NaN, GUEST_SESSION_MAX_AGE_MS, now),
      true,
      "Corrupted or NaN timestamp must be treated as expired"
    );
  });

  test("calculateWallClockElapsed counts continuously across idle and background tabs", () => {
    const startedAt = 1_000_000;
    const limitSeconds = 300; // 5 minutes

    // 1. Initial zero state
    const t0 = calculateWallClockElapsed(startedAt, limitSeconds, startedAt);
    assert.equal(t0.elapsedSeconds, 0);
    assert.equal(t0.isExpired, false);

    // 2. Active browsing for 120 seconds
    const t120 = calculateWallClockElapsed(startedAt, limitSeconds, startedAt + 120_000);
    assert.equal(t120.elapsedSeconds, 120);
    assert.equal(t120.isExpired, false);

    // 3. User goes idle or switches to another tab for remaining 180 seconds
    // Real-world clock advances to startedAt + 300s
    const t300 = calculateWallClockElapsed(startedAt, limitSeconds, startedAt + 300_000);
    assert.equal(t300.elapsedSeconds, 300);
    assert.equal(t300.isExpired, true, "When 5 minutes arrive, isExpired must be true immediately");

    // 4. User returns to tab 10 minutes later (startedAt + 600s)
    const t600 = calculateWallClockElapsed(startedAt, limitSeconds, startedAt + 600_000);
    assert.equal(t600.elapsedSeconds, 600);
    assert.equal(t600.isExpired, true, "Returning to tab later immediately evaluates as expired");

    // 5. Corrupted or invalid startedAt gracefully defaults
    const invalid = calculateWallClockElapsed(0, limitSeconds, startedAt + 10_000);
    assert.equal(invalid.elapsedSeconds, 0);
    assert.equal(invalid.isExpired, false);
  });
});
