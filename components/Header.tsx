import Logo from "@/components/Logo";
import NavItems from "@/components/NavItems";
import { SearchTrigger } from "@/components/MarketSearch";
import { MobileNav } from "./MobileNav";
import HeaderAccount from "@/components/HeaderAccount";
import HeaderDisplaySettings from "@/components/HeaderDisplaySettings";
import HeaderHomeLink from "@/components/HeaderHomeLink";

const Header = () => {
    return (
        <header className="sticky top-0 z-50 w-full border-b border-hairline-strong bg-surface-1/95 pt-safe shadow-sm backdrop-blur-xl">
            {/* h-14 / h-16 is assumed by the `h-below-header` utility used by
                full-height views (Schema). Keep them in sync. */}
            <div className="container flex h-14 items-center gap-2.5 px-3 sm:h-16 sm:gap-4 sm:px-6 lg:gap-6 lg:px-8">

                {/* Left: mobile menu + wordmark */}
                <div className="flex shrink-0 items-center gap-2.5">
                    <MobileNav />
                    <HeaderHomeLink>
                        <Logo priority className="h-6 sm:h-7" />
                        <span className="text-lg font-bold tracking-tight transition-colors group-hover:text-accent-ink sm:text-xl">
                            WOWS
                        </span>
                    </HeaderHomeLink>
                </div>

                <div className="hidden min-w-0 lg:block">
                    <NavItems />
                </div>

                {/* Right: search + account */}
                <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
                    <SearchTrigger
                        iconOnly
                        className="grid size-10 shrink-0 place-items-center rounded-lg text-text-secondary hover:bg-surface-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink lg:hidden"
                    />
                    <SearchTrigger
                        showShortcut
                        className="hidden h-9 min-w-40 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg border border-hairline bg-surface-2 px-2.5 text-left text-sm text-text-secondary hover:border-hairline-strong hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink lg:flex xl:min-w-52"
                    />
                    <HeaderDisplaySettings />
                    <HeaderAccount />
                </div>
            </div>
        </header>
    )
}
export default Header
