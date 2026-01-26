'use client';
import { useEffect, useRef } from 'react';

// To prevent loading tv.js multiple times
let isTvScriptAdded = false;
let tvScriptLoadingPromise: Promise<void> | null = null;

const useTradingViewWidget = (
  scriptUrl: string,
  config: Record<string, any>,
  height?: number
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

    const isAdvancedChart = scriptUrl.includes('tv.js');

    if (isAdvancedChart) {
      if (!container.id) {
        container.id = `tradingview_${Math.random().toString(36).substring(2, 11)}`;
      }

      const createWidget = () => {
        if (window.TradingView && container) {
          const widgetConfig = { ...config, container_id: container.id, height: height || 600, width: '100%' };
          const widget = new window.TradingView.widget(widgetConfig);
          widgetInstanceRef.current = widget;
        }
      };

      if (!isTvScriptAdded) {
        if (!tvScriptLoadingPromise) {
            tvScriptLoadingPromise = new Promise((resolve) => {
                const script = document.createElement('script');
                script.src = scriptUrl;
                script.type = 'text/javascript';
                script.async = true;
                script.onload = () => { // Fixed the syntax error here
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
