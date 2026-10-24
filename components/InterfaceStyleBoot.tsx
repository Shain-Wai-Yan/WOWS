"use client";

/**
 * Execute synchronously while parsing the server HTML, before first paint.
 * React-created scripts never execute. Mark client renders as a data block
 * to avoid its executable-script warning during navigation or recovery.
 * See Next's preventing-flash-before-hydration guide.
 */
export default function InterfaceStyleBoot() {
  return (
    <script
      id="wows-interface-style-boot"
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{
        __html: `(function(){try{var m=document.cookie.match(/(?:^|; )wows-interface-style=([^;]*)/);var s=m?decodeURIComponent(m[1]):localStorage.getItem('wows-interface-style');var style=(s==='tactical'||s==='standard'||s==='tactile')?s:'tactile';document.documentElement.setAttribute('data-style',style);}catch(e){document.documentElement.setAttribute('data-style','tactile');}})();`,
      }}
    />
  );
}
