'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- interfaces with the untyped window.TradingView global */
import { useEffect, useRef } from 'react';
import { UDFDatafeed } from '@/lib/udf-datafeed';
import { loadChartingLibrary } from '@/lib/charting-library-loader';

// Prevent loading the standard embed (tv.js) script multiple times.
let isTvScriptAdded = false;
let tvScriptLoadingPromise: Promise<void> | null = null;

const useTradingViewWidget = (
  scriptUrl: string,
  config: Record<string, any>,
  height?: number,
  containerId?: string
) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetInstanceRef = useRef<any>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let embedRaf = 0;

    // The widget's own iframe document paints white before its dark theme
    // applies, which flashes against this dark UI. `.tradingview-widget-container`
    // covers itself with an opaque surface-coloured overlay until we add
    // `tv-ready`. The timeout is a safety net: if the third-party script is
    // blocked or never loads, we still reveal the container rather than leaving
    // a permanently blank panel.
    let readyTimer = 0;
    let iframeObserver: MutationObserver | null = null;
    container.classList.remove('tv-ready');
    const markReady = () => {
      if (!container.isConnected) return;
      container.classList.add('tv-ready');
      if (iframeObserver) { iframeObserver.disconnect(); iframeObserver = null; }
    };
    readyTimer = window.setTimeout(markReady, 3000);

    // Reveal shortly after the widget iframe reports load. `load` fires when the
    // iframe document arrives, which is before TradingView paints its dark
    // theme — revealing on it directly still shows a white frame — so allow a
    // short grace period. The 3s cap above always wins, so this can only ever
    // shorten the veil, never extend it.
    const watchForIframe = () => {
      const existing = container.querySelector('iframe');
      if (existing) {
        existing.addEventListener('load', () => {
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
      if (iframeObserver) { iframeObserver.disconnect(); iframeObserver = null; }
      if (embedRaf) cancelAnimationFrame(embedRaf);
      if (widgetInstanceRef.current && typeof widgetInstanceRef.current.remove === 'function') {
        try { widgetInstanceRef.current.remove(); } catch { /* silent */ }
        widgetInstanceRef.current = null;
      }
      if (container) container.innerHTML = '';
    };

    const isChartingLibrary = scriptUrl.includes('charting_library');
    const isAdvancedChart = scriptUrl.includes('tv.js') || isChartingLibrary;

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
              };
              delete widgetConfig.container_id;

              if ((config as any).datafeedUrl) {
                try {
                  widgetConfig.datafeed = new UDFDatafeed((config as any).datafeedUrl);
                } catch (e) {
                  console.error('Failed to create UDF datafeed:', e);
                }
              }

              widgetConfig.overrides = {
                ...(config.overrides || {}),
                'mainSeriesProperties.style': config.style || 1,
                'paneProperties.background': '#131722',
                'paneProperties.backgroundType': 'solid',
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
        script.innerHTML = JSON.stringify({ ...config });
        container.appendChild(script);
      });
    }

    return cleanup;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scriptUrl, JSON.stringify(config), height]);

  return containerRef;
};

export default useTradingViewWidget;
