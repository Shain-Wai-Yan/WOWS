'use client';

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Cross-navigation between the three legal documents.
 *
 * They reference each other constantly, and a visitor who lands on one from a
 * footer link should not have to go back to the footer to reach the next.
 */
const LEGAL_PAGES = [
  { href: "/disclaimer", label: "Risk disclaimer" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
];

const LegalNav = () => {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Legal documents"
      className="inline-flex w-full gap-1 overflow-x-auto rounded-xl border border-hairline bg-surface-2 p-1 sm:w-auto"
    >
      {LEGAL_PAGES.map(({ href, label }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex-1 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-center text-sm font-medium transition-colors sm:flex-none ${
              active
                ? "bg-surface-1 text-gray-100 shadow-elev-1"
                : "text-gray-400 hover:text-gray-100"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
};

export default LegalNav;
