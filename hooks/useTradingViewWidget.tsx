'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- interfaces with the untyped window.TradingView global */
import { useEffect, useRef } from 'react';
import { UDFDatafeed } from '@/lib/udf-datafeed';
import { loadChartingLibrary } from '@/lib/charting-library-loader';
import { reportEmbedBlocked, reportEmbedSlowToLoad } from '@/lib/tv-embed-availability';

// Prevent loading the standard embed (tv.js) script multiple times.
let isTvScriptAdded = false;
let tvScriptLoadingPromise: Promise<void> | null = null;

/**
 * How long an embed gets to produce a loaded iframe before it is treated as
 * blocked rather than slow. Well clear of the 3s veil: revealing an empty panel
 * is cosmetic and can be optimistic, whereas declaring the CDN unreachable
 * swaps the widget out, so it should only happen once slowness stops being a
 * plausible explanation.
 *
 * A backstop rather than the main signal — the probe in
 * lib/tv-embed-availability.ts starts on mount and almost always settles first.
 * This covers the case where the loader script neither loads nor fires `error`,
 * which is what a silently dropped connection looks like.
 */
const EMBED_FAILURE_MS = 12000;

const useTradingViewWidget = (
  scriptUrl: string,
  config: Record<string, any>,
  height?: number,
  containerId?: string,
  /**
   * Set false to hold off creating the widget while keeping the container (and
   * its loading veil) mounted. Used to wait for the resolved colour theme:
   * building the widget first and correcting it afterwards would tear down and
   * refetch the entire third-party iframe.
   */
  enabled = true
) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetInstanceRef = useRef<any>(null);
  const datafeedRef = useRef<UDFDatafeed | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let embedRaf = 0;

    const isChartingLibrary = scriptUrl.includes('charting_library');
    const isAdvancedChart = scriptUrl.includes('tv.js') || isChartingLibrary;

    // The widget's own iframe document paints white before its dark theme
    // applies, which flashes against this dark UI. `.tradingview-widget-container`
    // covers itself with an opaque surface-coloured overlay until we add
    // `tv-ready`. The timeout is a safety net: if the third-party script is
    // blocked or never loads, we still reveal the container rather than leaving
    // a permanently blank panel.
    let readyTimer = 0;
    let blockedTimer = 0;
    let iframeObserver: MutationObserver | null = null;
    container.classList.remove('tv-ready');

    // Veil stays up, nothing is injected, and the effect re-runs once the caller
    // is ready. Deliberately before the fallback timer below: while disabled
    // there is no widget to give up waiting on.
    if (!enabled) return;

    const markReady = () => {
      if (!container.isConnected) return;
      container.classList.add('tv-ready');
      if (iframeObserver) { iframeObserver.disconnect(); iframeObserver = null; }
    };
    readyTimer = window.setTimeout(markReady, 3000);

    // Only third-party embeds can be cut off by a filtered network — the
    // charting library and its datafeed are both same-origin, so if the page
    // itself arrived they will too, and a slow chart must never be mistaken for
    // a blocked one.
    if (!isAdvancedChart) {
      blockedTimer = window.setTimeout(reportEmbedSlowToLoad, EMBED_FAILURE_MS);
    }

    // Reveal shortly after the widget iframe reports load. `load` fires when the
    // iframe document arrives, which is before TradingView paints its dark
    // theme — revealing on it directly still shows a white frame — so allow a
    // short grace period. The 3s cap above always wins, so this can only ever
    // shorten the veil, never extend it.
    const watchForIframe = () => {
      const existing = container.querySelector('iframe');
      if (existing) {
        existing.addEventListener('load', () => {
          // Cancels the "no iframe ever appeared" timer, and nothing more. A
          // loaded iframe proves the CDN is reachable but says nothing about the
          // data socket behind it — on a filtered network this fires and the box
          // stays empty, which is the whole failure being handled here. Only the
          // probe in lib/tv-embed-availability.ts may declare embeds healthy.
          window.clearTimeout(blockedTimer);
          window.setTimeout(markReady, 500);
        }, { once: true });
        return true;
      }
      return false;
    };
    if (!watchForIframe()) {
      iframeObserver = new MutationObserver(() => { if (watchForIframe()) iframeObserver?.disconnect(); });
      iframeObserver.observe(container, { childList: true, subtree: true });
    }

    const cleanup = () => {
      window.clearTimeout(readyTimer);
      window.clearTimeout(blockedTimer);
      if (iframeObserver) { iframeObserver.disconnect(); iframeObserver = null; }
      if (embedRaf) cancelAnimationFrame(embedRaf);
      if (widgetInstanceRef.current && typeof widgetInstanceRef.current.remove === 'function') {
        try { widgetInstanceRef.current.remove(); } catch { /* silent */ }
        widgetInstanceRef.current = null;
      }
      // Cancels polling and any in-flight request the widget can't reach itself.
      // `destroy` is idempotent, which StrictMode's mount→cleanup→mount needs.
      datafeedRef.current?.destroy();
      datafeedRef.current = null;
      if (container) container.innerHTML = '';
    };

    if (isAdvancedChart) {
      if (!container.id) {
        container.id = containerId || `tradingview_${Math.random().toString(36).substring(2, 11)}`;
      }
      const finalContainerId = container.id;

      const createWidget = () => {
        const elementInDOM = document.getElementById(finalContainerId);
        if (!elementInDOM) return;

        if (isChartingLibrary) {
          if ((window as any).TradingView?.widget) {
            try {
              const useAutosize = config.autosize === true;
              const widgetConfig: any = {
                ...config,
                container: elementInDOM,
                ...(useAutosize
                  ? { autosize: true }
                  : { height: height || 600, width: '100%', autosize: false }),
                // Runs indicator calculations off the main thread (CL v32). Set here
                // rather than in the caller's `config` so it stays out of the
                // JSON.stringify(config) effect dependency below.
                workers: { enabled: true },
                // Required for the above: the worker URL is resolved against
                // document.baseURI, which in the default blob: iframe cannot resolve
                // a relative path — worker startup then fails silently.
                enabled_features: [
                  'iframe_loading_same_origin',
                  'header_in_fullscreen_mode',
                  'side_toolbar_in_fullscreen_mode',
                  ...(config.enabled_features || []),
                ],
              };
              delete widgetConfig.container_id;

              if ((config as any).datafeedUrl) {
                try {
                  const datafeed = new UDFDatafeed((config as any).datafeedUrl);
                  datafeedRef.current = datafeed;
                  widgetConfig.datafeed = datafeed;
                } catch (e) {
                  console.error('Failed to create UDF datafeed:', e);
                }
              }

              // Caller overrides come LAST so they win. This used to hardcode
              // `paneProperties.background: '#131722'` after the spread, which
              // silently overrode every colour the caller passed and pinned the
              // chart to one dark surface. Colours now belong to the caller —
              // see `chartingLibraryOverrides` in lib/widget-theme.ts.
              widgetConfig.overrides = {
                'mainSeriesProperties.style': config.style || 1,
                ...(config.overrides || {}),
              };
              widgetConfig.disabled_features = [
                ...(config.disabled_features || []),
                'use_localstorage_for_settings',
                'save_chart_properties_to_local_storage',
              ];

              widgetInstanceRef.current = new (window as any).TradingView.widget(widgetConfig);
            } catch (e) {
              console.error('[TradingView] Error creating widget:', e);
            }
          }
        } else if ((window as any).TradingView && container) {
          const widgetConfig: any = { ...config, container_id: finalContainerId, height: height || 600, width: '100%' };
          widgetInstanceRef.current = new (window as any).TradingView.widget(widgetConfig);
        }
      };

      if (isChartingLibrary) {
        loadChartingLibrary()
          .then(() => requestAnimationFrame(createWidget))
          .catch((e) => console.error('[TradingView] Error loading charting library:', e));
      } else {
        if (!isTvScriptAdded) {
          if (!tvScriptLoadingPromise) {
            tvScriptLoadingPromise = new Promise((resolve) => {
              const script = document.createElement('script');
              script.src = scriptUrl;
              script.type = 'text/javascript';
              script.async = true;
              script.onload = () => { isTvScriptAdded = true; resolve(); };
              document.head.appendChild(script);
            });
          }
          tvScriptLoadingPromise.then(createWidget);
        } else {
          createWidget();
        }
      }
    } else {
      // Standard embed widget. Defer injection by one frame so React StrictMode's
      // dev mount→cleanup→mount doesn't inject twice and orphan the iframe (which
      // triggers "contentWindow is not available" errors). The first run's frame
      // is cancelled by its cleanup, so the widget is injected exactly once.
      embedRaf = requestAnimationFrame(() => {
        embedRaf = 0;
        container.innerHTML = '';

        // Canonical TradingView embed structure: a target div + the config script.
        const widgetTarget = document.createElement('div');
        widgetTarget.className = 'tradingview-widget-container__widget w-full h-full';
        container.appendChild(widgetTarget);

        const script = document.createElement('script');
        script.src = scriptUrl;
        script.type = 'text/javascript';
        script.async = true;
        // Fires when the loader never arrives — a filtered network, a blocked
        // DNS answer or a content blocker. The most direct evidence available
        // that embeds cannot work here, and it lands far sooner than the timer.
        script.onerror = () => reportEmbedBlocked();
        script.innerHTML = JSON.stringify({ ...config });
        container.appendChild(script);
      });
    }

    return cleanup;
  // Rebuilds whenever the config changes, which is how a theme switch reaches
  // the widget: the themed config hashes differently and the iframe is recreated
  // with the new `colorTheme`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scriptUrl, JSON.stringify(config), height, enabled]);

  return containerRef;
};

export default useTradingViewWidget;
