'use client';

import { useEffect, useState } from 'react';
import {
  getEmbedStatus,
  probeEmbedReachability,
  subscribeEmbedStatus,
  type EmbedStatus,
} from '@/lib/tv-embed-availability';

/**
 * Subscribes to the shared TradingView embed reachability verdict, and kicks off
 * the probe on first use. See lib/tv-embed-availability.ts for why this exists.
 */
export function useTradingViewEmbedStatus(): EmbedStatus {
  // Always `unknown` on the server and for the first client render, so the two
  // agree and hydration stays quiet. A verdict cached earlier in the tab is
  // adopted in the effect below, which is still before paint.
  const [status, setStatus] = useState<EmbedStatus>('unknown');

  useEffect(() => {
    setStatus(getEmbedStatus());
    const unsubscribe = subscribeEmbedStatus(setStatus);
    probeEmbedReachability();
    return unsubscribe;
  }, []);

  return status;
}

export default useTradingViewEmbedStatus;
