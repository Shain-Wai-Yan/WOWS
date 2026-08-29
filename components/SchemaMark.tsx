import type { SVGProps } from "react";

/** The Schema mark: connected entities arranged like a data relationship graph. */
export default function SchemaMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path
        d="M16 15.5 9.5 9M16 16.5 9.5 23M16 15.5 22.5 9M16 16.5 22.5 23"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.72"
      />
      <rect x="5.5" y="5.5" width="7" height="7" rx="2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.5" />
      <rect x="19.5" y="5.5" width="7" height="7" rx="2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.5" />
      <rect x="5.5" y="19.5" width="7" height="7" rx="2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.5" />
      <rect x="19.5" y="19.5" width="7" height="7" rx="2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="16" cy="16" r="4" fill="currentColor" />
      <path
        d="M16 13.5v5M13.5 16h5"
        stroke="var(--color-surface-1, #fff)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
