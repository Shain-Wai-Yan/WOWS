import type { SVGProps } from "react";

/**
 * Small, neutral crypto mark for navigation and compact UI.
 *
 * It is intentionally not a Bitcoin logo: the destination covers the whole
 * crypto market. The faceted center suggests a token/block while the outer
 * ring keeps the mark legible at the 14–18px sizes used in the nav.
 */
export default function CryptoLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="8.75" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="m12 6.6 4.1 5.4-4.1 5.4L7.9 12 12 6.6Z"
        fill="currentColor"
        fillOpacity=".14"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.35"
      />
      <path
        d="M8.55 12h6.9M12 6.6v10.8"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.15"
      />
      <circle cx="12" cy="6.6" r="1" fill="currentColor" />
      <circle cx="12" cy="17.4" r="1" fill="currentColor" />
    </svg>
  );
}
