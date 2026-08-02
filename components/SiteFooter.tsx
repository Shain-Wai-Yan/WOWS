import Link from "next/link";
import Image from "next/image";

/**
 * Site footer.
 *
 * Two jobs. First, it is the only place the legal pages are reachable from —
 * without it they exist but nothing links to them. Second, the risk line is
 * repeated here on every page rather than living only on `/disclaimer`: a
 * visitor looking at a simulated portfolio should not have to go find it.
 */

type FooterColumn = { heading: string; links: { href: string; label: string }[] };

const COLUMNS: FooterColumn[] = [
    {
        heading: "Markets",
        links: [
            { href: "/", label: "Dashboard" },
            { href: "/markets", label: "Movers" },
            { href: "/crypto-dashboard", label: "Crypto" },
            { href: "/calendar", label: "Calendar" },
            { href: "/compare", label: "Compare" },
        ],
    },
    {
        heading: "Product",
        links: [
            { href: "/trade", label: "Paper trading" },
            { href: "/ai-analyst", label: "AI Analyst" },
            { href: "/search", label: "Search" },
            { href: "/blogs", label: "Blogs" },
        ],
    },
    {
        heading: "Legal",
        links: [
            { href: "/disclaimer", label: "Risk disclaimer" },
            { href: "/terms", label: "Terms of service" },
            { href: "/privacy", label: "Privacy policy" },
        ],
    },
];

const SiteFooter = () => (
    <footer className="mt-auto border-t border-hairline bg-surface-1">
        <div className="container py-10 sm:py-12">
            <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 sm:gap-6">
                {/* Brand column spans the full width on the narrowest layout so
                    the wordmark isn't squeezed into a half-width cell. */}
                <div className="col-span-2 sm:col-span-1">
                    <Link href="/" className="flex items-center gap-2" aria-label="WOWS home">
                        <Image
                            src="/assets/icons/wolf-logo.png"
                            alt=""
                            width={32}
                            height={32}
                            className="h-8 w-8"
                        />
                        <span className="text-lg font-bold tracking-tight text-gray-100">WOWS</span>
                    </Link>
                    <p className="mt-3 max-w-xs text-sm leading-relaxed text-gray-500">
                        A market analysis terminal and risk-free trading simulator.
                    </p>
                </div>

                {COLUMNS.map((column) => (
                    <nav key={column.heading} aria-label={column.heading}>
                        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-100">
                            {column.heading}
                        </h2>
                        <ul className="space-y-2">
                            {column.links.map(({ href, label }) => (
                                <li key={href}>
                                    <Link
                                        href={href}
                                        className="text-sm text-gray-500 transition-colors hover:text-accent-ink"
                                    >
                                        {label}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </nav>
                ))}
            </div>

            <div className="mt-10 border-t border-hairline pt-6">
                <p className="text-xs leading-relaxed text-gray-500">
                    <strong className="font-semibold text-gray-400">
                        WOWS is an educational simulator.
                    </strong>{" "}
                    All trading on this platform uses virtual money. Nothing here is investment,
                    financial, legal or tax advice, and AI-generated commentary can be inaccurate.
                    Market data is provided by third parties and may be delayed. See the{" "}
                    <Link href="/disclaimer" className="text-accent-ink underline underline-offset-2">
                        full risk disclaimer
                    </Link>
                    .
                </p>
                <p className="mt-4 text-xs text-gray-500">
                    © {new Date().getFullYear()} Shain Studio. All rights reserved.
                </p>
            </div>
        </div>
    </footer>
);

export default SiteFooter;
