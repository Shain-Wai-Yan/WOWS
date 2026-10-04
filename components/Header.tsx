import Link from "next/link";
import Logo from "@/components/Logo";
import NavItems from "@/components/NavItems";
import SearchCommand from "@/components/SearchCommand";
import {searchStocks} from "@/lib/actions/finnhub.actions";
import { MobileNav } from "./MobileNav";
import ThemeToggle from "@/components/ThemeToggle";
import StyleToggle from "@/components/StyleToggle";
import HeaderAccount from "@/components/HeaderAccount";

const Header = async () => {
    const initialStocks = await searchStocks();

    return (
        <header className="sticky top-0 z-50 w-full neu-surface border-b border-[var(--neu-rim)] shadow-[0_4px_16px_var(--neu-shadow-dark-soft)] backdrop-blur-2xl pt-safe transition-all">
            {/* h-14 / h-16 is assumed by the `h-below-header` utility used by
                full-height views (Schema). Keep them in sync. */}
            <div className="container flex h-14 items-center gap-2 sm:h-16 sm:gap-4">

                {/* Left: mobile menu + wordmark */}
                <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-3">
                    <MobileNav initialStocks={initialStocks} />
                    <Link
                        href="/"
                        className="group neu-btn flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-1.5 transition-all hover:border-zinc-500/40 dark:hover:border-white/20"
                        aria-label="WOWS home"
                    >
                        <Logo priority className="h-6 sm:h-7" />
                        <span className="text-lg font-bold tracking-tight text-gray-100 transition-colors group-hover:text-accent-ink sm:text-xl">
                            WOWS
                        </span>
                        <span className="hidden border-l border-[var(--neu-rim-dark)] pl-3 text-[0.625rem] font-semibold uppercase tracking-[0.18em] text-gray-500 xl:inline">
                            Market terminal
                        </span>
                    </Link>
                </div>

                <nav className="hidden min-w-0 flex-1 justify-center lg:flex" aria-label="Main">
                    <div className="max-w-full rounded-2xl neu-inset-sm p-1">
                        <NavItems initialStocks={initialStocks} />
                    </div>
                </nav>

                {/* Right: search + account */}
                <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2.5">
                    {/* Search is inside the nav on desktop; on smaller screens it would otherwise be buried */}
                    <SearchCommand
                        renderAs="icon"
                        initialStocks={initialStocks}
                        className="neu-btn h-9 w-9 rounded-xl flex items-center justify-center text-zinc-400 hover:text-gray-100 lg:hidden"
                    />

                    {/* Interface style switcher (Tactile vs Standard) */}
                    <StyleToggle className="hidden md:inline-flex" />

                    {/* Theme switcher */}
                    <ThemeToggle className="hidden sm:inline-flex" />

                    <HeaderAccount />
                </div>
            </div>
        </header>
    )
}
export default Header
