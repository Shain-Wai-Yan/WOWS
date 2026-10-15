import React from 'react';
import Script from 'next/script';

declare global {
  interface Window {
    clarity?: (...args: unknown[]) => void;
  }
}

interface MicrosoftClarityProps {
  projectId?: string;
}

/**
 * Microsoft Clarity script loader for Next.js App Router.
 * Uses strategy="afterInteractive" to ensure zero impact on First Contentful Paint (FCP)
 * and Largest Contentful Paint (LCP).
 */
export default function MicrosoftClarity({ projectId }: MicrosoftClarityProps) {
  if (!projectId) return null;

  return (
    <Script
      id="microsoft-clarity"
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{
        __html: `
          (function(c,l,a,r,i,t,y){
              c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
              t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
              y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
          })(window, document, "clarity", "script", "${projectId}");
        `,
      }}
    />
  );
}

/**
 * Dispatch a custom event to Microsoft Clarity dashboard.
 */
export function trackClarityEvent(eventName: string) {
  if (typeof window !== 'undefined' && typeof window.clarity === 'function') {
    window.clarity('event', eventName);
  }
}

/**
 * Associate a user identifier with session replays in Microsoft Clarity.
 */
export function identifyClarityUser(
  customId: string,
  customSessionId?: string,
  customPageId?: string,
  friendlyName?: string
) {
  if (typeof window !== 'undefined' && typeof window.clarity === 'function') {
    window.clarity('identify', customId, customSessionId, customPageId, friendlyName);
  }
}
