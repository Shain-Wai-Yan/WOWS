'use client';

/**
 * Whether TradingView's embed infrastructure is reachable from this visitor's
 * network.
 *
 * Every embedded widget in the app — the ticker strip, the heatmap, the
 * calendar, the symbol profile — depends on three separate third-party hosts:
 * `s3.tradingview.com` for the loader script, `www.tradingview-widget.com` for
 * the iframe document (both CNAMEs onto Bunny CDN), and a websocket to
 * `widgetdata.tradingview.com` for the actual numbers. All three are networks we
 * do not serve, so any of them can fail while every same-origin part of the page
 * is fine.
 *
 * They do fail, in the field. Myanmar is the case that prompted this: without a
 * VPN the app loads, the self-hosted Advanced Chart loads — it is same-origin,
 * so if the page arrived it works — and every third-party widget renders as an
 * empty iframe box. That symptom is specifically the third failure: the CDN is
 * reachable, so the iframe chrome paints, and the data socket is not, so nothing
 * ever fills it. The same thing happens behind corporate firewalls and to anyone
 * running a content blocker, which is a far larger group than one country.
 *
 * None of it is fixable from our side of the wire. The iframe host is baked into
 * TradingView's loader, the iframe pulls further subresources from
 * `static.tradingview.com` and `s3-symbol-logo.tradingview.com`, and the quotes
 * arrive over a websocket to a host of its own — so proxying the script through
 * our origin would move one hop and leave the rest blocked. What is fixable is
 * the empty box. This module works out, once, whether those hosts answer, and
 * lets each widget render a first-party substitute when they don't.
 *
 * The verdict is process-wide and cached for the tab, so a blocked visitor pays
 * the detection cost on the first widget rather than on all eleven of them.
 */

export type EmbedStatus =
  /** Not yet determined — widgets render optimistically. */
  | 'unknown'
  /** The CDN answered; embeds behave normally. */
  | 'ok'
  /** Filtered, blocked or unroutable; widgets should substitute. */
  | 'blocked';

/**
 * Both third-party hosts a widget must reach, probed rather than assumed.
 *
 * The CDN alone is not enough to check, and checking it alone is what a first
 * attempt at this got wrong: where only the data socket is filtered, the script
 * downloads and the iframe paints, so a CDN-only probe reports a healthy embed
 * while the visitor is looking at an empty box. The data host is the one that
 * actually decides whether a widget shows numbers.
 *
 * The script URL is a real widget asset, so on a healthy network it is a cache
 * hit the first widget was about to make anyway. The socket URL answers HTTP 426
 * ("Upgrade Required") to a plain request, which is a response like any other —
 * enough to prove the host is routable from here.
 */
const PROBE_URLS = [
  'https://s3.tradingview.com/external-embedding/embed-widget-tickers.js',
  'https://widgetdata.tradingview.com/socket.io/websocket',
];

/**
 * Generous on purpose. A filtered network usually fails fast (DNS failure or a
 * TLS reset), and the slow case this must not misjudge is a working-but-poor
 * connection — exactly what the affected visitors are on. Nothing waits on this
 * timer: widgets render optimistically while it runs, so its only cost when it
 * runs long is that a broken panel takes longer to be replaced.
 */
const PROBE_TIMEOUT_MS = 8000;

const STORAGE_KEY = 'wows.tv-embeds';

let status: EmbedStatus = 'unknown';
let probeStarted = false;
const listeners = new Set<(next: EmbedStatus) => void>();

/**
 * Only `blocked` is ever persisted, never `ok`.
 *
 * Caching a success looked harmless and was the bug that made this whole module
 * do nothing: connect over a VPN once, the tab records `ok`, and then every
 * later load in that tab — VPN off, connections being reset — reads the stale
 * success and never re-checks. Anyone toggling a VPN hits this immediately, and
 * so does anyone whose network changes mid-session, which is most people on a
 * phone. Re-probing on each page load costs one small request; a stale `ok`
 * costs the entire feature.
 */
function readCache(): EmbedStatus {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === 'blocked' ? 'blocked' : 'unknown';
  } catch {
    // Storage disabled (Safari private mode, embedded webviews). The verdict
    // simply stops surviving navigation; detection still works per page.
    return 'unknown';
  }
}

/**
 * Where a verdict came from, in order of authority.
 *
 * - `probe` checks both hosts deliberately and is the only signal that can
 *   report success, so it wins outright — including over a `blocked` restored
 *   from storage, which is what lets a tab recover when a VPN comes up.
 * - `script-error` is a real failed request, so it overrules a standing `ok`,
 *   but it cannot revive embeds that something else already ruled out.
 * - `timeout` and `cache` are guesses. They fill a gap and never overrule.
 */
type VerdictSource = 'probe' | 'script-error' | 'timeout' | 'cache';

function mayApply(next: EmbedStatus, source: VerdictSource): boolean {
  if (next === status) return false;
  if (source === 'probe') return true;
  if (source === 'script-error') return status !== 'blocked';
  return status === 'unknown';
}

function apply(next: EmbedStatus, source: VerdictSource): void {
  if (next === 'unknown' || !mayApply(next, source)) return;

  status = next;

  try {
    // Only `blocked` is stored, and only to spare a known-blocked visitor the
    // broken-panel flash on the next page. It is a hint for first paint, never
    // the final word — the probe runs regardless and clears this the moment the
    // hosts answer again.
    if (next === 'blocked') sessionStorage.setItem(STORAGE_KEY, 'blocked');
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch { /* see readCache */ }

  if (process.env.NODE_ENV !== 'production') {
    console.info(`[tv-embeds] TradingView embeds: ${next} (${source})`);
  }

  listeners.forEach((listener) => listener(next));
}

/** Current verdict, including a provisional `blocked` restored from this tab. */
export function getEmbedStatus(): EmbedStatus {
  if (status === 'unknown' && typeof window !== 'undefined') {
    apply(readCache(), 'cache');
  }
  return status;
}

/**
 * An embed's loader script fired `error`, or a probe request was refused.
 *
 * An observed failure — `ERR_CONNECTION_RESET` from a filtered network, a
 * refused DNS answer, a content blocker — rather than an inference, so it may
 * overturn an earlier `ok`. It has to be able to: a connection can be reset on a
 * page whose probe succeeded moments earlier over a VPN that has since dropped.
 *
 * There is deliberately no "reachable" counterpart for widgets to call. A loaded
 * iframe looks like success and isn't — Chrome fires `load` on its own "refused
 * to connect" error page — so only the probe may conclude that embeds work.
 */
export function reportEmbedBlocked(): void {
  apply('blocked', 'script-error');
}

/**
 * An embed produced no iframe within its allotted time. Consistent with a block
 * and equally consistent with a slow link, so it only speaks when nothing else
 * has.
 */
export function reportEmbedSlowToLoad(): void {
  apply('blocked', 'timeout');
}

export function subscribeEmbedStatus(listener: (next: EmbedStatus) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * Re-checks from scratch after the connection changes underneath us.
 *
 * Not hypothetical: this filtering is done per-network, not per-country. The
 * same device in the same place gets working embeds on mobile data and reset
 * connections on fixed broadband, because the two carriers filter differently.
 * So "which network am I on" is a thing that changes mid-session — walk out of
 * WiFi range, or join it — and the verdict has to change with it, in both
 * directions, without a reload.
 *
 * Clearing `probeStarted` is the point: `probeEmbedReachability` is otherwise
 * once-per-page, and the status is reset to `unknown` so the fresh probe is
 * free to reach either conclusion rather than being outranked by the old one.
 */
function recheckAfterNetworkChange(): void {
  probeStarted = false;
  status = 'unknown';
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch { /* see readCache */ }
  probeEmbedReachability();
}

let networkListenersBound = false;

function bindNetworkChangeListeners(): void {
  if (networkListenersBound || typeof window === 'undefined') return;
  networkListenersBound = true;

  window.addEventListener('online', recheckAfterNetworkChange);

  // Network Information API — fires on a WiFi↔cellular switch that never drops
  // connectivity, which `online` does not catch. Chromium-only today, so it is
  // an upgrade rather than the mechanism; feature-detected because Safari and
  // Firefox do not ship it.
  const connection = (navigator as Navigator & {
    connection?: { addEventListener?: (t: string, l: () => void) => void };
  }).connection;
  connection?.addEventListener?.('change', recheckAfterNetworkChange);
}

/**
 * Starts the reachability probe. Safe to call from every widget: it runs once
 * per page load.
 *
 * Deliberately runs even when a verdict is already in hand. Skipping it while
 * one was cached is what broke this the first time round: a tab that recorded
 * `blocked` kept serving substitutes forever, because nothing was left that
 * could ever disagree — connect a VPN, reload, and the panels stayed replaced
 * with no request made and nothing logged. The probe is the only signal that can
 * say `ok`, so it has to keep running for the verdict to be recoverable.
 */
export function probeEmbedReachability(): void {
  if (typeof window === 'undefined') return;
  bindNetworkChangeListeners();
  if (probeStarted) return;
  probeStarted = true;

  // `no-cors` because neither host sends CORS headers for these paths. The
  // responses are opaque and their bodies unreadable, but the only bit needed
  // here is whether they resolved at all — a filtered path rejects instead, on
  // DNS failure, a TLS reset or the timeout below.
  const probe = (url: string) => fetch(url, {
    mode: 'no-cors',
    cache: 'no-store',
    signal: typeof AbortSignal?.timeout === 'function'
      ? AbortSignal.timeout(PROBE_TIMEOUT_MS)
      : undefined,
  });

  // `allSettled` so both answers are available, rather than `all`, which throws
  // away which host failed. The two are not interchangeable: the CDN failing
  // means no widget can render at all, whereas the data host failing on its own
  // is the subtler "iframe paints, stays empty" case. Reporting them separately
  // also means an oddity at one host cannot single-handedly blank out panels
  // that were working.
  const [cdn, data] = PROBE_URLS;
  Promise.allSettled([probe(cdn), probe(data)]).then(([cdnResult, dataResult]) => {
    if (cdnResult.status === 'fulfilled' && dataResult.status === 'fulfilled') {
      apply('ok', 'probe');
      return;
    }

    // A timeout means "blocked or just slow" and is treated as the guess it is.
    // Any other rejection is the network refusing the connection, which is
    // precisely what is being detected.
    const failure = cdnResult.status === 'rejected' ? cdnResult.reason : (dataResult as PromiseRejectedResult).reason;
    const timedOut = failure instanceof DOMException
      && (failure.name === 'TimeoutError' || failure.name === 'AbortError');

    if (process.env.NODE_ENV !== 'production') {
      console.info(
        '[tv-embeds] probe failed —',
        cdnResult.status === 'rejected' ? 'CDN unreachable' : 'CDN ok, data host unreachable',
        timedOut ? '(timed out)' : '(refused)',
      );
    }

    apply('blocked', timedOut ? 'timeout' : 'probe');
  });
}
