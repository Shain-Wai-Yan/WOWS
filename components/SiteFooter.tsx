import Link from "next/link";
import Image from "next/image";
import { AlertTriangle } from "lucide-react";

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
            { href: "/alerts", label: "Price alerts" },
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
        <div className="container py-12 sm:py-14">
            <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4">
                {/* Brand column spans the full width on the narrowest layout so
                    the wordmark isn't squeezed into a half-width cell. */}
                <div className="col-span-2 sm:col-span-1">
                    <Link href="/" className="inline-flex items-center gap-2" aria-label="WOWS home">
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
                    <p className="mt-4 text-xs text-gray-500">
                        Built by{" "}
                        <a
                            href="https://www.shainwaiyan.com"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-gray-400 underline-offset-2 transition-colors hover:text-accent-ink hover:underline"
                        >
                            Shain Studio
                        </a>
                    </p>
                </div>

                {COLUMNS.map((column) => (
                    <nav key={column.heading} aria-label={column.heading}>
                        <h2 className="mb-3.5 text-[11px] font-semibold uppercase tracking-wider text-gray-100">
                            {column.heading}
                        </h2>
                        <ul className="space-y-2.5">
                            {column.links.map(({ href, label }) => (
                                <li key={href}>
                                    <Link
                                        href={href}
                                        className="text-sm text-gray-500 underline-offset-2 transition-colors hover:text-accent-ink hover:underline"
                                    >
                                        {label}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </nav>
                ))}
            </div>

            {/* Risk notice. Boxed rather than set as fine print — it is the one
                thing on this page a regulator or a confused beginner needs to
                actually read. */}
            <div className="mt-12 flex gap-3 rounded-xl border border-hairline bg-surface-2 p-4">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" aria-hidden />
                <p className="text-xs leading-relaxed text-gray-500">
                    <strong className="font-semibold text-gray-400">
                        WOWS is an educational simulator.
                    </strong>{" "}
                    All trading on this platform uses virtual money. Nothing here is investment,
                    financial, legal or tax advice, and AI-generated commentary can be inaccurate.
                    Market data is provided by third parties and may be delayed. Read the{" "}
                    <Link
                        href="/disclaimer"
                        className="text-accent-ink underline underline-offset-2"
                    >
                        full risk disclaimer
                    </Link>
                    .
                </p>
            </div>

            <div className="mt-6 flex flex-col gap-3 border-t border-hairline pt-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-gray-500">
                    © {new Date().getFullYear()} Shain Studio. All rights reserved.
                </p>
                <p className="text-xs text-gray-500">
                    Charting by TradingView · Market data from Finnhub &amp; Yahoo Finance
                </p>
            </div>
        </div>
    </footer>
);

export default SiteFooter;
