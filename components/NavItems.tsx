'use client'

import { NAV_ITEMS, type NavLeaf } from "@/lib/constants";
import Link from "next/link";
import { usePathname } from "next/navigation";
import SearchCommand from "@/components/SearchCommand";
import { cn } from "@/lib/utils";
import {
    BriefcaseBusiness,
    CalendarDays,
    CandlestickChart,
    ChartNoAxesCombined,
    GitCompareArrows,
    LayoutDashboard,
    ListFilter,
    Newspaper,
    Sparkles,
    SquareTerminal,
    TrendingUp,
    Trophy,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import CryptoLogo from "@/components/CryptoLogo";
import SchemaMark from "@/components/SchemaMark";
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

/** `/` must match exactly — every other path starts with it too. `/trade` exact to differentiate from `/trade/leaderboard`. */
const matches = (pathname: string, href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/trade') return pathname === '/trade';
    return pathname.startsWith(href);
};

const SECTION_ICONS: Record<string, LucideIcon> = {
    Dashboard: ChartNoAxesCombined,
    Markets: CandlestickChart,
    Trade: BriefcaseBusiness,
    Research: Sparkles,
};

type NavIcon = LucideIcon | typeof CryptoLogo | typeof SchemaMark;

const LEAF_ICONS: Record<string, NavIcon> = {
    "/dashboard": ChartNoAxesCombined,
    "/workstation": SquareTerminal,
    "/markets/gainers": TrendingUp,
    "/markets/screener": ListFilter,
    "/crypto-dashboard": CryptoLogo,
    "/calendar": CalendarDays,
    "/compare": GitCompareArrows,
    "/trade": BriefcaseBusiness,
    "/trade/leaderboard": Trophy,
    "/ai-analyst": SchemaMark,
    "/blogs": Newspaper,
};

const getLeafIcon = (href: string) => LEAF_ICONS[href] ?? ChartNoAxesCombined;

/** Active marker for the desktop bar. */
const ActiveUnderline = () => (
    <span aria-hidden className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-brand-400 shadow-[0_0_12px_var(--brand-400)]" />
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
}) => {
    const Icon = getLeafIcon(href);

    return (
        <Link
            href={href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
                "relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] transition-colors",
                active
                    ? "bg-tint-strong font-medium text-gray-100"
                    : "text-gray-400 hover:bg-tint-strong hover:text-gray-100",
            )}
        >
            <Icon className={cn("h-[18px] w-[18px]", active ? "text-accent-ink" : "text-gray-500")} aria-hidden="true" />
            <span>{label}</span>
            {active && (
                <span
                    aria-hidden
                    className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-brand-400"
                />
            )}
        </Link>
    );
};

const NavItems = ({ initialStocks, orientation = 'horizontal', onNavigate }: NavItemsProps) => {
    const pathname = usePathname();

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
                            <li key="search-trigger" className="order-first mb-3">
                                <SearchCommand
                                    renderAs="text"
                                    label="Search markets"
                                    initialStocks={initialStocks}
                                    className="flex h-11 w-full items-center rounded-xl border border-hairline bg-surface-2 px-3 text-[0.9375rem] text-gray-400 shadow-elev-1 hover:border-hairline-strong hover:bg-surface-3 hover:text-gray-100"
                                />
                            </li>
                        );
                    }

                    if (entry.type === 'link') {
                        const Icon = entry.href === '/dashboard' ? LayoutDashboard : BriefcaseBusiness;
                        const active = isActive(entry.href);

                        return (
                            <li key={entry.href}>
                                <Link
                                    href={entry.href}
                                    onClick={onNavigate}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        "relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] transition-colors",
                                        active
                                            ? "bg-tint-strong font-medium text-gray-100"
                                            : "text-gray-400 hover:bg-tint-strong hover:text-gray-100",
                                    )}
                                >
                                    <Icon className={cn("h-[18px] w-[18px]", active ? "text-accent-ink" : "text-gray-500")} aria-hidden="true" />
                                    {entry.label}
                                    {active && <span aria-hidden className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-brand-400" />}
                                </Link>
                            </li>
                        );
                    }

                    const GroupIcon = SECTION_ICONS[entry.label] ?? ChartNoAxesCombined;

                    return (
                        <li key={entry.label} className={cn(i > 0 && "mt-4")}>
                            <p className="mb-1 flex items-center gap-2 px-3 text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-gray-500">
                                <GroupIcon className="h-3.5 w-3.5 text-accent-ink/70" aria-hidden="true" />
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
        <NavigationMenu viewport={false} className="w-full max-w-none">
            <NavigationMenuList className="w-full justify-center gap-0 text-sm font-medium">
                {NAV_ITEMS.map((entry) => {
                    if (entry.type === 'search') {
                        return (
                            <NavigationMenuItem key="search-trigger" className="ml-1 border-l border-hairline pl-1">
                                <SearchCommand
                                    renderAs="text"
                                    label="Search markets"
                                    showShortcut
                                    initialStocks={initialStocks}
                                    className="flex h-9 min-w-[8.5rem] items-center rounded-lg px-3 text-gray-400 transition-colors hover:bg-tint-strong hover:text-gray-100 xl:min-w-[11rem]"
                                />
                            </NavigationMenuItem>
                        );
                    }

                    if (entry.type === 'link') {
                        const active = isActive(entry.href);
                        const Icon = entry.href === '/dashboard' ? LayoutDashboard : BriefcaseBusiness;

                        return (
                            <NavigationMenuItem key={entry.href}>
                                <Link
                                    href={entry.href}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        "relative flex h-9 items-center gap-2 whitespace-nowrap rounded-lg px-3 transition-colors",
                                        active
                                            ? "bg-surface-1 text-gray-100 shadow-elev-1"
                                            : "text-gray-400 hover:bg-tint-strong hover:text-gray-100",
                                    )}
                                >
                                    <Icon className={cn("h-3.5 w-3.5", active ? "text-accent-ink" : "text-gray-500")} aria-hidden="true" />
                                    {entry.label}
                                    {active && <ActiveUnderline />}
                                </Link>
                            </NavigationMenuItem>
                        );
                    }

                    const active = isGroupActive(entry.items);
                    const isDashboardGroup = entry.label === 'Dashboard';
                    const activeLabel = isDashboardGroup && matches(pathname, '/workstation')
                        ? 'Workstation'
                        : entry.label;
                    const GroupIcon = isDashboardGroup && matches(pathname, '/workstation')
                        ? SquareTerminal
                        : (SECTION_ICONS[entry.label] ?? ChartNoAxesCombined);

                    return (
                        <NavigationMenuItem key={entry.label}>
                            <NavigationMenuTrigger
                                className={cn(
                                    "relative h-9 rounded-lg bg-transparent px-3 text-sm font-medium transition-colors",
                                    "hover:bg-tint-strong focus:bg-tint-strong data-[state=open]:bg-surface-1 data-[state=open]:shadow-elev-1",
                                    active
                                        ? "text-gray-100"
                                        : "text-gray-400 hover:text-gray-100 focus:text-gray-100 data-[state=open]:text-gray-100",
                                )}
                            >
                                <GroupIcon className={cn("mr-2 h-3.5 w-3.5", active ? "text-accent-ink" : "text-gray-500")} aria-hidden="true" />
                                {activeLabel}
                                {active && <ActiveUnderline />}
                            </NavigationMenuTrigger>
                            <NavigationMenuContent className="rounded-xl border-hairline bg-surface-1/95 p-1.5 shadow-elev-overlay backdrop-blur-xl">
                                <ul className="w-72">
                                    {entry.items.map((item) => {
                                        const itemActive = isActive(item.href);
                                        const ItemIcon = getLeafIcon(item.href);

                                        return (
                                            <li key={item.href}>
                                                <Link
                                                    href={item.href}
                                                    aria-current={itemActive ? 'page' : undefined}
                                                    className={cn(
                                                        "group flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors",
                                                        itemActive
                                                            ? "bg-tint-strong text-gray-100"
                                                            : "text-gray-400 hover:bg-tint-strong hover:text-gray-100",
                                                    )}
                                                >
                                                    <ItemIcon className={cn("mt-0.5 h-4 w-4 shrink-0", itemActive ? "text-accent-ink" : "text-gray-500 group-hover:text-accent-ink")} aria-hidden="true" />
                                                    <span className="min-w-0">
                                                        <span className="block text-sm font-medium">{item.label}</span>
                                                        {item.description && (
                                                            <span className="mt-0.5 block text-xs leading-snug text-gray-500">
                                                                {item.description}
                                                            </span>
                                                        )}
                                                    </span>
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
    );
};

export default NavItems;
