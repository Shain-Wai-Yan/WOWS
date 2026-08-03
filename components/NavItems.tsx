'use client'

import { NAV_ITEMS, type NavLeaf } from "@/lib/constants";
import Link from "next/link";
import { usePathname } from "next/navigation";
import SearchCommand from "@/components/SearchCommand";
import {
    NavigationMenu,
    NavigationMenuContent,
    NavigationMenuItem,
    NavigationMenuList,
    NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";

type NavItemsProps = {
    initialStocks: StockWithWatchlistStatus[];
    /** `vertical` is used inside the mobile menu sheet. */
    orientation?: 'horizontal' | 'vertical';
    /** Called after a destination is picked, so the sheet can close itself. */
    onNavigate?: () => void;
};

/** `/` must match exactly — every other path starts with it too. */
const matches = (pathname: string, href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

/** Active marker for the desktop bar. */
const ActiveUnderline = () => (
    <span aria-hidden className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-yellow-400" />
);

/**
 * Row in the mobile sheet. The active marker is a left rail here rather than
 * the desktop underline — an underline in a stacked list reads as a divider
 * between rows instead of a state on one.
 */
const VerticalLink = ({
    href,
    label,
    active,
    onNavigate,
}: {
    href: string;
    label: string;
    active: boolean;
    onNavigate?: () => void;
}) => (
    <Link
        href={href}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        className={[
            "relative block rounded-lg px-3 py-2.5 text-base transition-colors",
            active
                ? "bg-tint-strong text-gray-100"
                : "text-gray-400 hover:bg-tint-strong hover:text-gray-100",
        ].join(" ")}
    >
        {label}
        {active && (
            <span
                aria-hidden
                className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-yellow-400"
            />
        )}
    </Link>
);

const NavItems = ({ initialStocks, orientation = 'horizontal', onNavigate }: NavItemsProps) => {
    const pathname = usePathname()

    const isActive = (href: string) => matches(pathname, href);
    const isGroupActive = (items: NavLeaf[]) => items.some((i) => matches(pathname, i.href));

    // The sheet has vertical room the top bar does not, so it flattens every
    // group into a labelled section rather than nesting dropdowns inside a
    // drawer — a menu inside an overlay is awkward to drive on a phone.
    if (orientation === 'vertical') {
        return (
            <ul className="flex flex-col gap-1">
                {NAV_ITEMS.map((entry, i) => {
                    if (entry.type === 'search') {
                        return (
                            <li key="search-trigger">
                                <SearchCommand
                                    renderAs="text"
                                    label="Search"
                                    initialStocks={initialStocks}
                                    className="w-full justify-start rounded-lg px-3 py-2.5 text-base text-gray-400 hover:bg-tint-strong hover:text-gray-100"
                                />
                            </li>
                        );
                    }

                    if (entry.type === 'link') {
                        return (
                            <li key={entry.href}>
                                <VerticalLink
                                    href={entry.href}
                                    label={entry.label}
                                    active={isActive(entry.href)}
                                    onNavigate={onNavigate}
                                />
                            </li>
                        );
                    }

                    return (
                        <li key={entry.label} className={i > 0 ? "mt-3" : undefined}>
                            <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-gray-500">
                                {entry.label}
                            </p>
                            <ul className="flex flex-col gap-1">
                                {entry.items.map((item) => (
                                    <li key={item.href}>
                                        <VerticalLink
                                            href={item.href}
                                            label={item.label}
                                            active={isActive(item.href)}
                                            onNavigate={onNavigate}
                                        />
                                    </li>
                                ))}
                            </ul>
                        </li>
                    );
                })}
            </ul>
        );
    }

    return (
        // `viewport={false}` anchors each dropdown under its own trigger. The
        // shared viewport positions itself against the menu root, which sits in
        // a `justify-center` nav, so the panel drifted away from the item that
        // opened it.
        <NavigationMenu viewport={false} className="max-w-none">
            <NavigationMenuList className="gap-1 text-sm font-medium">
                {NAV_ITEMS.map((entry) => {
                    if (entry.type === 'search') {
                        return (
                            <NavigationMenuItem key="search-trigger">
                                <SearchCommand
                                    renderAs="text"
                                    label="Search"
                                    initialStocks={initialStocks}
                                    className="rounded-lg px-3 py-2 text-gray-400 hover:bg-tint-strong hover:text-gray-100"
                                />
                            </NavigationMenuItem>
                        );
                    }

                    if (entry.type === 'link') {
                        const active = isActive(entry.href);
                        return (
                            <NavigationMenuItem key={entry.href}>
                                <Link
                                    href={entry.href}
                                    aria-current={active ? 'page' : undefined}
                                    className={[
                                        "relative block whitespace-nowrap rounded-lg px-3 py-2 transition-colors",
                                        active
                                            ? "bg-tint-strong text-gray-100"
                                            : "text-gray-400 hover:bg-tint-strong hover:text-gray-100",
                                    ].join(" ")}
                                >
                                    {entry.label}
                                    {active && <ActiveUnderline />}
                                </Link>
                            </NavigationMenuItem>
                        );
                    }

                    const active = isGroupActive(entry.items);
                    return (
                        <NavigationMenuItem key={entry.label}>
                            <NavigationMenuTrigger
                                className={[
                                    "relative h-auto rounded-lg bg-transparent px-3 py-2 text-sm font-medium transition-colors",
                                    "hover:bg-tint-strong focus:bg-tint-strong data-[state=open]:bg-tint-strong data-[state=open]:hover:bg-tint-strong",
                                    active
                                        ? "text-gray-100"
                                        : "text-gray-400 hover:text-gray-100 focus:text-gray-100 data-[state=open]:text-gray-100",
                                ].join(" ")}
                            >
                                {entry.label}
                                {active && <ActiveUnderline />}
                            </NavigationMenuTrigger>
                            <NavigationMenuContent className="border-hairline bg-surface-1 shadow-elev-2">
                                <ul className="w-64 p-1.5">
                                    {entry.items.map((item) => {
                                        const itemActive = isActive(item.href);
                                        return (
                                            <li key={item.href}>
                                                <Link
                                                    href={item.href}
                                                    aria-current={itemActive ? 'page' : undefined}
                                                    className={[
                                                        "block rounded-lg px-3 py-2 transition-colors",
                                                        itemActive
                                                            ? "bg-tint-strong text-gray-100"
                                                            : "text-gray-400 hover:bg-tint-strong hover:text-gray-100",
                                                    ].join(" ")}
                                                >
                                                    <span className="block text-sm font-medium">{item.label}</span>
                                                    {item.description && (
                                                        <span className="mt-0.5 block text-xs leading-snug text-gray-500">
                                                            {item.description}
                                                        </span>
                                                    )}
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </NavigationMenuContent>
                        </NavigationMenuItem>
                    );
                })}
            </NavigationMenuList>
        </NavigationMenu>
    )
}

export default NavItems
