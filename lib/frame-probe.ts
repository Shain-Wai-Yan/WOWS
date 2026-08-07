'use client';

/**
 * A bounded sample of how well this machine is actually painting.
 *
 * `hooks/useDeviceTier.ts` guesses a pane budget from core count and reported
 * memory. Those two numbers cannot see a laptop that is thermally throttled, a
 * CPU already busy with something else, a browser with sixty other tabs, or an
 * integrated GPU driving a 5K display — all of which are the difference between
 * eight charts rendering and eight charts stuttering. This measures the thing
 * the guess was a proxy for.
 *
 * Everything here is bounded on purpose. A permanent `requestAnimationFrame`
 * monitor is itself work on every frame, which means the tool for protecting
 * weak devices would run continuously on precisely the weak devices — and would
 * keep running long after the one decision it informs has been made. So a probe
 * samples for a fixed window, settles, and stops. Nothing loops.
 */

/** Frames skipped before sampling starts, so layout and paint churn from a just-created chart doesn't count. */
const WARMUP_FRAMES = 3;

/** Below this many usable samples the answer is noise, and a downgrade decision should not be made from noise. */
const MIN_SAMPLES = 12;

export type FrameProbeResult = {
  /** Median milliseconds between frames. 16.7 is a clean 60fps; 33.3 is 30fps. */
  medianFrameMs: number;
  samples: number;
};

export type FrameProbe = {
  /** Resolves with the measurement, or `null` when the window was inconclusive. */
  result: Promise<FrameProbeResult | null>;
  /** Stops sampling immediately; `result` resolves `null`. Safe to call twice. */
  cancel: () => void;
};

/**
 * Median rather than mean: a single garbage collection pause or a scroll jank
 * spike would drag an average well past the threshold and trigger a downgrade
 * the machine did not need. The median asks the question that actually matters
 * — is this *sustained* — and ignores the outlier.
 */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/**
 * Samples frame intervals for `durationMs`, then stops.
 *
 * Resolves `null` — meaning "no opinion", never "slow" — when the sample cannot
 * be trusted: the tab was hidden, or too few frames arrived. That distinction is
 * load-bearing. Browsers stop firing `requestAnimationFrame` entirely in a
 * background tab, so a probe running there would collect nothing and, if that
 * were read as zero frames per second, would tear a healthy eight-pane layout
 * down to one while the user was reading another tab.
 */
export function probeFrameRate(durationMs = 4000): FrameProbe {
  // No `window` (SSR) means no opinion, and the caller already handles `null`.
  if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') {
    return { result: Promise.resolve(null), cancel: () => {} };
  }

  let rafId = 0;
  let timeoutId = 0;
  let settled = false;
  let seen = 0;
  let last = 0;
  const deltas: number[] = [];

  let resolve!: (value: FrameProbeResult | null) => void;
  const result = new Promise<FrameProbeResult | null>((r) => { resolve = r; });

  const stop = (value: FrameProbeResult | null) => {
    if (settled) return;
    settled = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (timeoutId) window.clearTimeout(timeoutId);
    rafId = 0;
    timeoutId = 0;
    resolve(value);
  };

  // Started hidden: rAF will not fire, so there is nothing to measure.
  if (document.hidden) {
    return { result: Promise.resolve(null), cancel: () => {} };
  }

  const tick = (now: number) => {
    rafId = 0;
    if (settled) return;

    // The tab went to the background mid-window. Whatever was collected up to
    // that point describes a tab that was being throttled, not a slow machine.
    if (document.hidden) {
      stop(null);
      return;
    }

    seen += 1;
    if (seen > WARMUP_FRAMES) {
      if (last) deltas.push(now - last);
      last = now;
    } else {
      last = now;
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);

  // The only thing that ends the sampling window. Also the backstop for a tab
  // that is hidden between frames, where `tick` would otherwise never run again
  // and this promise would never settle.
  timeoutId = window.setTimeout(() => {
    stop(
      deltas.length >= MIN_SAMPLES
        ? { medianFrameMs: median(deltas), samples: deltas.length }
        : null
    );
  }, durationMs);

  return { result, cancel: () => stop(null) };
}
