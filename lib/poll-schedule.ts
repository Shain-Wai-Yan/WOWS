/**
 * Scheduling rules shared by the client-side pollers.
 *
 * Kept out of the hook itself so the decision logic is testable without a React
 * renderer. The semantics deliberately match the chart datafeed's realtime poll
 * (see lib/udf-datafeed.ts): pause entirely while the tab is hidden, catch up
 * once on refocus, and floor the catch-up so tab-flipping can't burst requests.
 */

/** Minimum gap between a visibility-triggered refresh and the last request. */
export const DEFAULT_REFRESH_FLOOR_MS = 15_000;

export interface PollDecisionInput {
  /** Whether the document is currently hidden. */
  hidden: boolean;
  /** Timestamp of the last request, or 0 if none has been made. */
  lastPollAt: number;
  /** Now, in epoch ms. */
  now: number;
  /** True when the tab regaining focus triggered this, rather than the interval. */
  fromVisibility: boolean;
  /** Floor applied to visibility-triggered polls only. */
  refreshFloorMs?: number;
}

/**
 * Whether a poll should be issued.
 *
 * The floor applies only to visibility-triggered polls. Applying it to the
 * scheduled one would gate the interval on a second, unrelated constant — so
 * lowering the interval below the floor would silently stop polling altogether.
 */
export function shouldPoll({
  hidden,
  lastPollAt,
  now,
  fromVisibility,
  refreshFloorMs = DEFAULT_REFRESH_FLOOR_MS,
}: PollDecisionInput): boolean {
  // Never spend upstream quota on a tab nobody is looking at.
  if (hidden) return false;
  if (fromVisibility && now - lastPollAt < refreshFloorMs) return false;
  return true;
}
