'use client';
import { useEffect, useRef } from 'react';
import { UDFDatafeed } from '@/lib/udf-datafeed';

// To prevent loading tv.js multiple times
let isTvScriptAdded = false;
let tvScriptLoadingPromise: Promise<void> | null = null;

let isChartingLibraryAdded = false;
let chartingLibraryLoadingPromise: Promise<void> | null = null;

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

    const cleanup = () => {
      if (widgetInstanceRef.current && typeof widgetInstanceRef.current.remove === 'function') {
        widgetInstanceRef.current.remove();
        widgetInstanceRef.current = null;
      }
      if (container) {
        container.innerHTML = '';
      }
    };

    const isChartingLibrary = scriptUrl.includes('charting_library');
    const isAdvancedChart = scriptUrl.includes('tv.js') || isChartingLibrary;

    if (isAdvancedChart) {
      // Ensure container has a valid ID
      if (!container.id) {
        container.id = containerId || `tradingview_${Math.random().toString(36).substring(2, 11)}`;
      }

      const finalContainerId = container.id;
      console.log('[TradingView] Container ID set to:', finalContainerId);

      const createWidget = () => {
        if (!container) {
          console.error('[TradingView] Container ref is null');
          return;
        }

        // Verify the element exists in the DOM
        const elementInDOM = document.getElementById(finalContainerId);
        if (!elementInDOM) {
          console.error('[TradingView] Element with ID not found in DOM:', finalContainerId);
          return;
        }

        console.log('[TradingView] Element found in DOM:', elementInDOM);
        
        if (isChartingLibrary) {
          // For charting_library, use TradingView.widget from the advanced library
          if ((window as any).TradingView && (window as any).TradingView.widget) {
            try {
              // For the advanced charting library, DON'T pass container_id string
              // Instead, pass the element and library_path
              const widgetConfig: any = {
                ...config,
                container: elementInDOM, // Pass the actual element instead of container_id
                height: height || 600,
                width: '100%',
              };

              // Remove container_id if it exists to avoid conflicts
              delete widgetConfig.container_id;

              // If datafeedUrl is provided, create a UDF datafeed instance
              if ((config as any).datafeedUrl) {
                try {
                  widgetConfig.datafeed = new UDFDatafeed((config as any).datafeedUrl);
                  console.log('[TradingView] UDF Datafeed created');
                } catch (e) {
                  console.error('Failed to create UDF datafeed:', e);
                }
              }
widgetConfig.overrides = {
  ...(config.overrides || {}),
  "mainSeriesProperties.style": config.style || 1,
  "paneProperties.background": "#131722",
  "paneProperties.backgroundType": "solid",
};

widgetConfig.disabled_features = [
  ...(config.disabled_features || []),
  "use_localstorage_for_settings",
  "save_chart_properties_to_local_storage",
];
              console.log('[TradingView] Widget config (with container element):', { ...widgetConfig, container: 'HTMLElement' });
              console.log('[TradingView] Creating widget...');
              const widget = new (window as any).TradingView.widget(widgetConfig);
              widgetInstanceRef.current = widget;
              console.log('[TradingView] Widget created successfully');
            } catch (e) {
              console.error('[TradingView] Error creating widget:', e);
              console.error('[TradingView] Error stack:', (e as any).stack);
            }
          } else {
            console.warn('[TradingView] TradingView.widget not available');
            console.warn('[TradingView] Available on window.TradingView:', Object.keys((window as any).TradingView || {}));
          }
        } else {
          // For embedded tv.js widgets
          if ((window as any).TradingView && container) {
            const widgetConfig: any = { ...config, container_id: finalContainerId, height: height || 600, width: '100%' };
            const widget = new (window as any).TradingView.widget(widgetConfig);
            widgetInstanceRef.current = widget;
          }
        }
      };

      // Load charting library
      if (isChartingLibrary) {
        if (!isChartingLibraryAdded) {
          if (!chartingLibraryLoadingPromise) {
            chartingLibraryLoadingPromise = new Promise((resolve, reject) => {
              const script = document.createElement('script');
              script.src = scriptUrl;
              script.type = 'text/javascript';
              script.async = true;
              script.onload = () => {
                console.log('[TradingView] Charting library loaded');
                isChartingLibraryAdded = true;
                resolve();
              };
              script.onerror = () => {
                console.error('[TradingView] Failed to load charting library:', scriptUrl);
                reject(new Error('Failed to load charting library'));
              };
              document.head.appendChild(script);
            });
          }
          chartingLibraryLoadingPromise
            .then(() => {
              // Wait for next frame AND give library time to fully initialize
              return new Promise((resolve) => {
                requestAnimationFrame(() => {
                  setTimeout(createWidget, 200);
                });
              });
            })
            .catch((e) => console.error('[TradingView] Error loading charting library:', e));
        } else {
          createWidget();
        }
      } else {
        // Load standard tv.js embed widget
        if (!isTvScriptAdded) {
          if (!tvScriptLoadingPromise) {
            tvScriptLoadingPromise = new Promise((resolve) => {
              const script = document.createElement('script');
              script.src = scriptUrl;
              script.type = 'text/javascript';
              script.async = true;
              script.onload = () => {
                isTvScriptAdded = true;
                resolve();
              };
              document.head.appendChild(script);
            });
          }
          tvScriptLoadingPromise.then(createWidget);
        } else {
          createWidget();
        }
      }
    } else {
      // Clear the container first to prevent duplicates
      container.innerHTML = ''; 

      const script = document.createElement('script');
      script.src = scriptUrl;
      script.type = 'text/javascript';
      script.async = true;
      
      // We MUST add the container_id to the config inside the script tag
      const finalConfig = { 
        ...config, 
        container_id: container.id || "tradingview-widget-container" 
      };
      
      script.innerHTML = JSON.stringify(finalConfig);
      container.appendChild(script);
    }

    return cleanup;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scriptUrl, JSON.stringify(config), height]);

  return containerRef;
};

export default useTradingViewWidget;
