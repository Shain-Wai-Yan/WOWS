'use client'

import {NAV_ITEMS} from "@/lib/constants";
import Link from "next/link";
import {usePathname} from "next/navigation";
import SearchCommand from "@/components/SearchCommand";

type NavItemsProps = {
    initialStocks: StockWithWatchlistStatus[];
    /** `vertical` is used inside the mobile menu sheet. */
    orientation?: 'horizontal' | 'vertical';
    /** Called after a destination is picked, so the sheet can close itself. */
    onNavigate?: () => void;
};

const NavItems = ({ initialStocks, orientation = 'horizontal', onNavigate }: NavItemsProps) => {
    const pathname = usePathname()

    const isActive = (path: string) => {
        if (path === '/') return pathname === '/';

        return pathname.startsWith(path);
    }

    const vertical = orientation === 'vertical';

    return (
        <ul
            className={
                vertical
                    ? "flex flex-col gap-1"
                    : "flex items-center gap-1 text-sm font-medium"
            }
        >
            {NAV_ITEMS.map(({ href, label }) => {
                if (href === '/search') return (
                    <li key="search-trigger">
                        <SearchCommand
                            renderAs="text"
                            label="Search"
                            initialStocks={initialStocks}
                            className={
                                vertical
                                    ? "w-full justify-start rounded-lg px-3 py-2.5 text-base text-gray-400 hover:bg-tint-strong hover:text-gray-100"
                                    : "rounded-lg px-3 py-2 text-gray-400 hover:bg-tint-strong hover:text-gray-100"
                            }
                        />
                    </li>
                )

                const active = isActive(href);

                return (
                    <li key={href}>
                        <Link
                            href={href}
                            onClick={onNavigate}
                            aria-current={active ? 'page' : undefined}
                            className={[
                                "relative block rounded-lg transition-colors",
                                vertical
                                    ? "px-3 py-2.5 text-base"
                                    : "px-3 py-2 whitespace-nowrap",
                                active
                                    ? "bg-tint-strong text-gray-100"
                                    : "text-gray-400 hover:bg-tint-strong hover:text-gray-100",
                            ].join(" ")}
                        >
                            {label}
                            {/* Active marker: an underline on the desktop bar,
                                a left rail in the vertical sheet. */}
                            {active && (
                                <span
                                    aria-hidden
                                    className={
                                        vertical
                                            ? "absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-yellow-400"
                                            : "absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-yellow-400"
                                    }
                                />
                            )}
                        </Link>
                    </li>
                )
            })}
        </ul>
    )
}
export default NavItems
