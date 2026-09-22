import { TRADINGVIEW_EXCHANGES } from './constants.ts';

/**
 * The UDF configuration the charting library asks for via `onReady`.
 *
 * Shared by /api/tradingview/config and lib/udf-datafeed.ts. It is static — no
 * database, no upstream provider, no per-user variation — so the datafeed serves
 * it from here rather than paying a network round trip for a constant. That RTT
 * sat at the head of the critical path: the library will not resolve a symbol,
 * let alone request bars, until `onReady` has called back.
 *
 * The route stays as the documented UDF surface for anything that expects to
 * fetch it, and so the two can never disagree.
 */
export const DATAFEED_CONFIG = {
  supported_resolutions: ['1', '5', '15', '30', '60', 'D', 'W', 'M'],
  supports_search: true,
  supports_group_request: false,
  supports_marks: false,
  supports_timescale_marks: true,
  exchanges: TRADINGVIEW_EXCHANGES,
  // The datafeed implements getServerTime, which the library uses once per
  // session to establish a clock offset.
  supports_time: true,
} as const;
