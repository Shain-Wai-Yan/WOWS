import Link from "next/link";
import Image from "next/image";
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
        <header className="sticky top-0 z-50 w-full border-b border-hairline bg-gray-900/85 backdrop-blur-xl pt-safe">
            {/* h-14 / h-16 is assumed by the `h-below-header` utility used by
                full-height views (AI Analyst). Keep them in sync. */}
            <div className="container flex h-14 items-center gap-2 sm:h-16 sm:gap-4">

                {/* Left: mobile menu + wordmark. The full nav only fits from lg
                    up — six items at desktop spacing overflowed the bar
                    between 640px and 1024px, which is why this is lg and not
                    sm. */}
                <div className="flex min-w-0 items-center gap-1 sm:gap-3">
                    <MobileNav initialStocks={initialStocks} />
                    <Link
                        href="/"
                        className="flex shrink-0 items-center gap-2 rounded-lg"
                        aria-label="WOWS home"
                    >
                        <Image
                            src="/assets/icons/wolf-logo.png"
                            alt=""
                            width={40}
                            height={40}
                            priority
                            className="h-8 w-8 sm:h-10 sm:w-10"
                        />
                        <span className="text-lg font-bold tracking-tight text-gray-100 sm:text-xl">
                            WOWS
                        </span>
                    </Link>
                </div>

                <nav className="hidden lg:flex lg:min-w-0 lg:flex-1 lg:justify-center" aria-label="Main">
                    <NavItems initialStocks={initialStocks} />
                </nav>

                {/* Right: search + account. `ml-auto` keeps this pinned right
                    at every width, including when the nav is hidden. */}
                <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
                    {/* Search is inside the nav on desktop; on smaller screens
                        it would otherwise be buried in the menu sheet. */}
                    <SearchCommand renderAs="icon" initialStocks={initialStocks} className="lg:hidden" />

                    {/* Below sm the bar is already full (menu, wordmark, search,
                        auth buttons), so the toggle lives in the nav sheet
                        instead — see MobileNav. */}
                    <ThemeToggle className="hidden sm:inline-flex" />

                    {user ? (
                        <UserDropdown user={user} />
                    ) : (
                        <div className="flex items-center gap-1 sm:gap-2">
                            <Button variant="ghost" asChild className="h-9 px-2.5 text-sm text-gray-400 hover:bg-tint-strong hover:text-accent-ink sm:px-3">
                                <Link href="/sign-in">Sign in</Link>
                            </Button>
                            <Button asChild className="h-9 bg-yellow-500 px-3 text-sm font-bold text-ink hover:bg-yellow-400">
                                <Link href="/sign-up">Sign up</Link>
                            </Button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    )
}
export default Header
