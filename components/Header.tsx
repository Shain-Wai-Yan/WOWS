import Link from "next/link";
import Logo from "@/components/Logo";
import NavItems from "@/components/NavItems";
import UserDropdown from "@/components/UserDropdown";
import SearchCommand from "@/components/SearchCommand";
import {searchStocks} from "@/lib/actions/finnhub.actions";
import { Button } from "@/components/ui/button";
import { MobileNav } from "./MobileNav";
import ThemeToggle from "@/components/ThemeToggle";

const Header = async ({ user }: { user: User | null }) => {
    const initialStocks = await searchStocks();

    return (
        <header className="sticky top-0 z-50 w-full border-b border-hairline bg-surface-0/90 shadow-[0_1px_0_var(--tint)] backdrop-blur-2xl pt-safe">
            {/* h-14 / h-16 is assumed by the `h-below-header` utility used by
                full-height views (AI Analyst). Keep them in sync. */}
            <div className="container flex h-14 items-center gap-2 sm:h-16 sm:gap-4">

                {/* Left: mobile menu + wordmark. The full nav only fits from lg
                    up — six items at desktop spacing overflowed the bar
                    between 640px and 1024px, which is why this is lg and not
                    sm. */}
                <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-3">
                    <MobileNav initialStocks={initialStocks} />
                    <Link
                        href="/"
                        className="group flex shrink-0 items-center gap-2 rounded-lg px-1 py-1"
                        aria-label="WOWS home"
                    >
                        <Logo priority className="h-6 sm:h-7" />
                        <span className="text-lg font-bold tracking-tight text-gray-100 transition-colors group-hover:text-accent-ink sm:text-xl">
                            WOWS
                        </span>
                        <span className="hidden border-l border-hairline pl-3 text-[0.625rem] font-semibold uppercase tracking-[0.18em] text-gray-500 xl:inline">
                            Market terminal
                        </span>
                    </Link>
                </div>

                <nav className="hidden min-w-0 flex-1 justify-center lg:flex" aria-label="Main">
                    <div className="max-w-full rounded-xl border border-hairline bg-surface-2/60 p-1 shadow-elev-1">
                        <NavItems initialStocks={initialStocks} />
                    </div>
                </nav>

                {/* Right: search + account. `ml-auto` keeps this pinned right
                    at every width, including when the nav is hidden. */}
                <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
                    {/* Search is inside the nav on desktop; on smaller screens
                        it would otherwise be buried in the menu sheet. */}
                    <SearchCommand renderAs="icon" initialStocks={initialStocks} className="rounded-xl border border-transparent hover:border-hairline lg:hidden" />

                    {/* Below sm the bar is already full (menu, wordmark, search,
                        auth buttons), so the toggle lives in the nav sheet
                        instead — see MobileNav. */}
                    <ThemeToggle className="hidden sm:inline-flex" />

                    {user ? (
                        <UserDropdown user={user} />
                    ) : (
                        <div className="flex items-center gap-1 sm:gap-2">
                            <Button variant="ghost" asChild className="hidden h-9 px-2.5 text-sm text-gray-400 hover:bg-tint-strong hover:text-accent-ink sm:inline-flex sm:px-3">
                                <Link href="/sign-in">Sign in</Link>
                            </Button>
                            <Button asChild className="h-9 rounded-lg bg-gradient-to-b from-brand-300 to-brand-500 px-2.5 text-sm font-bold text-ink shadow-elev-1 hover:from-brand-400 hover:to-brand-600 sm:px-3">
                                <Link href="/sign-up">
                                    <span className="sm:hidden">Join</span>
                                    <span className="hidden sm:inline">Sign up</span>
                                </Link>
                            </Button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    )
}
export default Header
