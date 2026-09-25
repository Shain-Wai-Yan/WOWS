'use client';

import { memo, useEffect, useRef, useState } from 'react';
import { usePaperTrading } from '@/components/PaperTradingProvider';
import { getLivePrice } from '@/lib/actions/paperTrading.actions';
import { liveTicks } from '@/lib/live-ticks';
import { marketDataHub } from '@/lib/market-engine/market-data-hub';
import { detectCryptoVenueAndSymbol } from '@/lib/stream/symbols';
import { classifyPaperAsset } from '@/lib/watchlist/format';
import styles from './ChartTradeOverlay.module.css';

interface ChartTradeOverlayProps {
  symbol: string;
  isSplitMode: boolean;
  canDock: boolean;
  isUnder?: boolean;
  totalRows?: number;
  /**
   * Standalone chart widgets do not have ChartPane's same-origin DOM observer.
   * When enabled, the overlay follows the last visible legend row and hides
   * while TradingView menus or dialogs cover the chart.
   */
  observeChartChrome?: boolean;
}

/**
 * Pane-scoped trading controls that visually sit on the chart while remaining
 * outside TradingView's iframe. Container queries make the control adapt to
 * the pane it actually occupies, including mixed layouts where viewport-based
 * breakpoints cannot know how much room a specific chart received.
 */
function ChartTradeOverlay({
  symbol,
  isSplitMode,
  canDock,
  isUnder = false,
  totalRows = 1,
  observeChartChrome = false,
}: ChartTradeOverlayProps) {
  const { openTicket, authenticated } = usePaperTrading();
  const [price, setPrice] = useState<number | null>(null);
  const [liveBid, setLiveBid] = useState<number | null>(null);
  const [liveAsk, setLiveAsk] = useState<number | null>(null);
  const [chartChromeOpen, setChartChromeOpen] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const assetType = classifyPaperAsset({ symbol });

  useEffect(() => {
    if (!authenticated || !observeChartChrome) return;

    const overlay = overlayRef.current;
    const host = overlay?.closest<HTMLElement>('[data-chart-trade-host]');
    if (!host) return;
    const chartHost = host;

    let disposed = false;
    let iframe: HTMLIFrameElement | null = null;
    let iframeDocument: Document | null = null;
    let chartObserver: MutationObserver | null = null;
    let hostObserver: MutationObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let checkFrame = 0;
    let previousTop = '';
    let previousMenuOpen = false;

    const hasVisibleBox = (candidate: Element) => {
      const style = iframeDocument?.defaultView?.getComputedStyle(candidate);
      return style?.display !== 'none'
        && style?.visibility !== 'hidden'
        && style?.opacity !== '0'
        && candidate.getClientRects().length > 0;
    };

    const hasClassPrefix = (element: Element, prefix: string) => (
      Array.from(element.classList).some((className) => className.startsWith(prefix))
    );

    const clearAnchor = () => {
      if (previousTop === '') return;
      previousTop = '';
      chartHost.style.removeProperty('--chart-trade-top');
    };

    const checkChartChrome = () => {
      if (disposed || !iframe || !iframeDocument?.body) return;

      try {
        const menuCandidates = iframeDocument.querySelectorAll(
          '[class*="drawer"], [class*="positionBottom"], [class*="backdrop"], [data-role="menu"], [data-name="menu-inner"], [data-name="popup-menu-container"], [class*="menuWrap"], [class*="menuBox"], [class*="popup-menu"], [data-role="dialog"], [class*="dialog-"], .tv-dialog, [class*="contentDefaultAppearanceMobile"]',
        );
        let menuOpen = Array.from(menuCandidates).some(hasVisibleBox);
        if (!menuOpen) {
          const overlapRoot = iframeDocument.getElementById('overlap-manager-root')
            || iframeDocument.querySelector('[data-qa-id="overlap-manager-root"]');
          if (overlapRoot) {
            menuOpen = Array.from(overlapRoot.children).some((child) => {
              if (!hasVisibleBox(child)) return false;
              const tooltipOnly = child.querySelector('[class*="tooltip"], [class*="lollipop"], [class*="hint"]');
              return !tooltipOnly
                && ((child as HTMLElement).offsetWidth > 40
                  || (child as HTMLElement).offsetHeight > 40
                  || child.children.length > 0);
            });
          }
        }
        if (menuOpen !== previousMenuOpen) {
          previousMenuOpen = menuOpen;
          setChartChromeOpen(menuOpen);
        }

        const sources = Array.from(iframeDocument.querySelectorAll('[class*="sourcesWrapper-"]'))
          .find(hasVisibleBox);
        if (!sources) {
          clearAnchor();
          return;
        }
        const rows = Array.from(sources.querySelectorAll('[class*="item-"]'))
          .filter((element) => hasClassPrefix(element, 'item-') && hasVisibleBox(element));
        if (rows.length === 0) {
          clearAnchor();
          return;
        }

        const lastRowBottom = rows.reduce(
          (bottom, row) => Math.max(bottom, row.getBoundingClientRect().bottom),
          0,
        );
        const iframeRect = iframe.getBoundingClientRect();
        const hostRect = chartHost.getBoundingClientRect();
        const portraitPhone = window.matchMedia(
          '(max-width: 767px) and (orientation: portrait)',
        ).matches;
        const stacked = hostRect.width <= 360 || portraitPhone;
        const controlsHeight = stacked ? 62 : hostRect.width <= 420 ? 32 : 34;
        const requestedTop = iframeRect.top - hostRect.top + lastRowBottom + 4;
        const top = Math.max(8, Math.min(requestedTop, hostRect.height - controlsHeight - 8));
        const nextTop = `${Math.round(top)}px`;
        if (nextTop !== previousTop) {
          previousTop = nextTop;
          chartHost.style.setProperty('--chart-trade-top', nextTop);
        }
      } catch {
        // The CSS fallback remains usable if a future library build changes its
        // internal DOM or the iframe stops being same-origin.
      }
    };

    const scheduleCheck = () => {
      if (checkFrame || disposed) return;
      checkFrame = window.requestAnimationFrame(() => {
        checkFrame = 0;
        checkChartChrome();
      });
    };

    const disconnectDocument = () => {
      chartObserver?.disconnect();
      chartObserver = null;
      resizeObserver?.disconnect();
      resizeObserver = null;
      iframeDocument?.defaultView?.removeEventListener('resize', scheduleCheck);
      iframeDocument = null;
    };

    const handleIframeLoad = () => connectChart(true);

    const disconnectChart = () => {
      disconnectDocument();
      iframe?.removeEventListener('load', handleIframeLoad);
      iframe = null;
    };

    function connectChart(force = false) {
      const nextIframe = chartHost.querySelector<HTMLIFrameElement>('iframe');
      if (!nextIframe || (!force && nextIframe === iframe && iframeDocument)) return;
      if (nextIframe !== iframe) {
        disconnectChart();
        iframe = nextIframe;
        iframe.addEventListener('load', handleIframeLoad);
      } else {
        disconnectDocument();
      }
      try {
        const nextDocument = nextIframe.contentDocument || nextIframe.contentWindow?.document;
        if (!nextDocument?.body) return;
        iframeDocument = nextDocument;
        chartObserver = new MutationObserver(scheduleCheck);
        chartObserver.observe(nextDocument.body, {
          childList: true,
          subtree: true,
          attributes: true,
          characterData: true,
          attributeFilter: ['class', 'style', 'aria-expanded'],
        });
        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(scheduleCheck);
          resizeObserver.observe(chartHost);
        }
        nextDocument.defaultView?.addEventListener('resize', scheduleCheck, { passive: true });
        scheduleCheck();
      } catch {
        // Cross-origin access is not expected for these self-hosted charts, but
        // the overlay still has stable CSS positioning if it happens.
      }
    }

    hostObserver = new MutationObserver(() => connectChart());
    hostObserver.observe(chartHost, { childList: true, subtree: true });
    connectChart();

    return () => {
      disposed = true;
      hostObserver?.disconnect();
      disconnectChart();
      if (checkFrame) window.cancelAnimationFrame(checkFrame);
      clearAnchor();
      setChartChromeOpen(false);
    };
  }, [authenticated, observeChartChrome]);

  useEffect(() => {
    if (!authenticated) {
      setPrice(null);
      setLiveBid(null);
      setLiveAsk(null);
      return;
    }

    // Never carry the previous instrument's quote across a pane symbol change.
    // The new request may be slow or unsupported, in which case showing the
    // old price beside the new symbol would be materially misleading.
    setPrice(null);
    setLiveBid(null);
    setLiveAsk(null);
    let active = true;
    let requestRevision = 0;
    let liveRevision = 0;
    let refreshInFlight = false;
    const refresh = async () => {
      if (refreshInFlight) return;
      refreshInFlight = true;
      const request = ++requestRevision;
      const liveAtStart = liveRevision;
      try {
        const next = await getLivePrice(symbol, assetType);
        if (
          active
          && request === requestRevision
          && liveRevision === liveAtStart
          && next !== null
          && Number.isFinite(next)
          && next > 0
        ) {
          setPrice(next);
        }
      } catch {
        // Trading remains available when a quote refresh is temporarily down.
      } finally {
        refreshInFlight = false;
      }
    };

    void refresh();
    let unsubCrypto: (() => void) | null = null;
    const cryptoInfo = detectCryptoVenueAndSymbol(symbol);
    if (assetType === 'crypto' && cryptoInfo.supportsDirectMarketData) {
      unsubCrypto = marketDataHub.subscribeQuote(cryptoInfo.venue, cryptoInfo.symbol, (q) => {
        if (!active) return;
        liveRevision += 1;
        if (q.bid > 0) setLiveBid(q.bid);
        if (q.ask > 0) setLiveAsk(q.ask);
        const mid = q.ask > 0 && q.bid > 0 ? (q.bid + q.ask) / 2 : q.ask || q.bid;
        if (mid > 0) setPrice(mid);
      });
    }
    const release = unsubCrypto
      ? () => {}
      : liveTicks.subscribe(symbol, (tick) => {
          if (active && Number.isFinite(tick.price) && tick.price > 0) {
            liveRevision += 1;
            setPrice(tick.price);
          }
        });

    // Live ticks / WS quotes are the primary source. This slower refresh repairs a stale
    // display after sleep, connectivity loss, or a closed market reconnect.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 60_000);

    return () => {
      active = false;
      release();
      if (unsubCrypto) unsubCrypto();
      window.clearInterval(timer);
    };
  }, [assetType, authenticated, symbol]);

  if (!authenticated) return null;

  // Preserve cents for ordinary equities while retaining four significant
  // digits for sub-dollar crypto and penny assets. This avoids presenting a
  // valid positive quote as 0.00 without making common prices visually noisy.
  const formatExact = (val: number | null) => {
    if (val === null || !Number.isFinite(val) || val <= 0) return null;
    return val < 1 ? val.toPrecision(4) : val.toFixed(2);
  };

  const buyExactQuote = formatExact(liveAsk ?? price);
  const sellExactQuote = formatExact(liveBid ?? price);
  // An order control must never hide executable-price changes behind a compact
  // suffix. CSS adapts the typography in narrow panes; the value stays exact.
  const buyQuote = buyExactQuote ?? '—';
  const sellQuote = sellExactQuote ?? '—';
  const presentation = canDock ? 'dock' : 'modal';
  const positionClass = isSplitMode ? styles.split : styles.single;
  const shortClass = isSplitMode && totalRows >= 5 ? styles.short : '';

  return (
    <div ref={overlayRef} className={styles.overlay}>
      <div
        className={`${styles.controls} ${positionClass} ${shortClass} ${isUnder || chartChromeOpen ? styles.under : ''}`}
        role="group"
        aria-label={`Trade ${symbol}`}
      >
        <button
          type="button"
          onClick={() => openTicket(symbol, assetType, { presentation, side: 'buy' })}
          className={`${styles.button} ${styles.buy}`}
          aria-label={`Buy ${symbol}${buyExactQuote === null ? '' : ` at ${buyExactQuote}`}`}
          title={`Buy ${symbol}`}
        >
          <span className={styles.price}>{buyQuote}</span>
          <span className={styles.side}>Buy</span>
        </button>

        <span className={styles.market} aria-hidden="true">MKT</span>

        <button
          type="button"
          onClick={() => openTicket(symbol, assetType, { presentation, side: 'sell' })}
          className={`${styles.button} ${styles.sell}`}
          aria-label={`Sell ${symbol}${sellExactQuote === null ? '' : ` at ${sellExactQuote}`}`}
          title={`Sell ${symbol}`}
        >
          <span className={styles.price}>{sellQuote}</span>
          <span className={styles.side}>Sell</span>
        </button>
      </div>
    </div>
  );
}

export default memo(ChartTradeOverlay);
