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
 *
 * The artwork sits behind the content, one image per theme. See `FooterArt`
 * for why it is not a band above the text.
 */

type FooterColumn = { heading: string; links: { href: string; label: string }[] };

const COLUMNS: FooterColumn[] = [
    {
        heading: "Markets",
        links: [
            { href: "/dashboard", label: "Dashboard" },
            { href: "/markets/gainers", label: "Movers" },
            { href: "/crypto-dashboard", label: "Crypto" },
            { href: "/calendar", label: "Calendar" },
            { href: "/compare", label: "Compare" },
            { href: "/stocks", label: "Stock directory" },
        ],
    },
    {
        heading: "Product",
        links: [
            // Point at the marketing pages, not the gated tools (/trade,
            // /alerts) directly — the footer renders for signed-out visitors
            // too, and those URLs 307 anyone without a session straight to
            // /sign-in. /ai-analyst is already correct: it branches on
            // session itself rather than needing a separate marketing URL.
            { href: "/paper-trading", label: "Paper trading" },
            { href: "/ai-analyst", label: "AI Analyst" },
            { href: "/price-alerts", label: "Price alerts" },
            { href: "/charts", label: "Charts" },
            { href: "/search", label: "Search" },
            { href: "/blogs", label: "Blogs" },
            { href: "/glossary", label: "Glossary" },
        ],
    },
    {
        heading: "Company",
        links: [
            { href: "/about", label: "About" },
            { href: "/data-sources", label: "Data sources" },
            { href: "/disclaimer", label: "Risk disclaimer" },
            { href: "/terms", label: "Terms of service" },
            { href: "/privacy", label: "Privacy policy" },
        ],
    },
];

/**
 * The artwork, behind the footer's own content rather than stacked above it.
 *
 * That placement is the point: a separate band would have added its full height
 * to every page in the app, so the picture now occupies space the footer was
 * already spending. It can therefore be far bigger — roughly 500px of frame at
 * desktop instead of 200 — for nothing.
 *
 * It is anchored to the top and given an explicit height rather than filling the
 * footer, because the footer is tall and narrow on a phone. `object-cover` in a
 * 375×1200 box would crop a thin vertical ribbon out of a 16:9 photograph; a
 * fixed wide block keeps a real slice of the composition at every width.
 */
const FooterArt = () => (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-[300px] sm:h-[400px] lg:h-[500px]" aria-hidden>
        {/* Each image gets its own `object-position`: the animals read from
            their heads and horns, which sit above centre, and the rocket wants
            the moon behind it. */}
        <Image
            src="/assets/images/footer-light.webp"
            alt=""
            fill
            sizes="100vw"
            loading="eager"
            className="object-cover object-[center_42%] dark:hidden"
        />
        <Image
            src="/assets/images/footer-bull-bear.webp"
            alt=""
            fill
            sizes="100vw"
            loading="eager"
            className="hidden object-cover object-[center_38%] dark:block"
        />

        {/* Two overlays, both tuned as light as the text will allow.
            The flat one buys contrast for the brand and the column headings
            sitting over the busiest part of the picture; the light theme needs
            more of it because dark type on a mid-blue sky is the hard case,
            where the dark theme's artwork is already almost black.
            The gradient hands the image off to the surface so the lower half of
            the footer — dense links, the risk notice — sits on solid colour. */}
        <div className="absolute inset-0 bg-surface-1/48 dark:bg-surface-1/38" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-surface-1/35 to-surface-1" />
    </div>
);

const SiteFooter = () => (
    <footer className="relative isolate mt-auto overflow-hidden bg-surface-1">
        <FooterArt />

        <div className="container relative pb-10 pt-12 sm:pb-12 sm:pt-14">
            {/* Brand, on solid surface directly under the band. */}
            <div className="mb-10 text-center [text-shadow:0_1px_12px_var(--surface-1)] sm:mb-12">
                <Link
                    href="/"
                    className="inline-flex items-center gap-2.5"
                    aria-label="WOWS home"
                >
                    <Image
                        src="/assets/icons/wolf-logo.png"
                        alt=""
                        width={40}
                        height={40}
                        className="h-8 w-8 sm:h-9 sm:w-9"
                    />
                    <span className="text-xl font-bold tracking-tight text-gray-100 sm:text-2xl">
                        WOWS
                    </span>
                </Link>
                <p className="mx-auto mt-2 max-w-sm text-sm text-gray-400">
                    A market analysis terminal and risk-free trading simulator.
                </p>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-10 [text-shadow:0_1px_12px_var(--surface-1)] sm:grid-cols-3">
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
                                        className="text-sm text-gray-400 underline-offset-2 transition-colors hover:text-accent-ink hover:underline"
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
                    <Link href="/disclaimer" className="text-accent-ink underline underline-offset-2">
                        full risk disclaimer
                    </Link>
                    .
                </p>
            </div>

            <div className="mt-6 flex flex-col gap-3 border-t border-hairline pt-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-gray-500">
                    © {new Date().getFullYear()}{" "}
                    <a
                        href="https://www.shainwaiyan.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline-offset-2 transition-colors hover:text-accent-ink hover:underline"
                    >
                        Shain Studio
                    </a>
                    . All rights reserved.
                </p>
                <p className="text-xs text-gray-500">
                    Charting by TradingView · Market data from Finnhub &amp; Yahoo Finance
                </p>
            </div>
        </div>
    </footer>
);

export default SiteFooter;
