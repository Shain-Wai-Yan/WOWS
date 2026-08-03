'use client';

import { useEffect, useState } from 'react';
import { liveTicks } from '@/lib/live-ticks';

/**
 * Whether the charts are currently being fed by the live tick stream.
 *
 * Exists so the "Live" badge can tell the truth. Before the stream, that badge
 * was hardcoded and sat above data refreshed on a 60-second poll — which is a
 * claim worth being careful about on a product that shows people prices. This
 * reports false whenever the stream is unconfigured, unreachable, out of symbol
 * slots, or carrying a symbol it has no feed for, all of which leave the chart
 * on the poll it always had.
 */
export function useLiveStreamStatus(): boolean {
  // Always false on the server and for the first client render: subscribing
  // during render would not hydrate consistently, and a badge that flips from
  // "Live" to "Delayed" on hydration is worse than one that arrives a tick late.
  const [streaming, setStreaming] = useState(false);

  useEffect(() => liveTicks.onStatusChange(setStreaming), []);

  return streaming;
}

export default useLiveStreamStatus;
