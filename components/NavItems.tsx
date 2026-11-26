'use client'

import { NAV_ITEMS, type NavLeaf } from "@/lib/constants";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
    BriefcaseBusiness,
    CalendarDays,
    CandlestickChart,
    ArrowUpRight,
    ChartNoAxesCombined,
    GitCompareArrows,
    Globe,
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
    NavigationMenuLink,
    NavigationMenuList,
    NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";

type NavItemsProps = {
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
    "/stocks": TrendingUp,
    "/economy": Globe,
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

const navControl = "h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-2 hover:text-text-primary focus:bg-surface-2 focus:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink xl:px-3";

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
            prefetch={href === "/economy" ? false : undefined}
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

const NavItems = ({ orientation = 'horizontal', onNavigate }: NavItemsProps) => {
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
        <NavigationMenu viewport={false} aria-label="Main navigation" delayDuration={160} className="max-w-none">
            <NavigationMenuList className="justify-start gap-0.5 text-sm font-medium">
                {NAV_ITEMS.map((entry) => {
                    if (entry.type === 'link') {
                        const active = isActive(entry.href);
                        const Icon = entry.href === '/dashboard' ? LayoutDashboard : BriefcaseBusiness;

                        return (
                            <NavigationMenuItem key={entry.href}>
                                <Link
                                    href={entry.href}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn("flex", navControl, active && "bg-surface-2 text-text-primary")}
                                >
                                    <Icon className={cn("h-3.5 w-3.5", active ? "text-accent-ink" : "text-zinc-500")} aria-hidden="true" />
                                    {entry.label}
                                </Link>
                            </NavigationMenuItem>
                        );
                    }

                    const active = isGroupActive(entry.items);
                    const GroupIcon = SECTION_ICONS[entry.label] ?? ChartNoAxesCombined;

                    return (
                        <NavigationMenuItem key={entry.label}>
                            <NavigationMenuTrigger
                                className={cn(
                                    navControl,
                                    "bg-transparent [&>svg:last-child]:ml-0! hover:bg-surface-2! data-[state=open]:bg-surface-2! data-[state=open]:text-text-primary",
                                    active && "bg-surface-2 font-semibold text-text-primary",
                                )}
                            >
                                <GroupIcon className={cn("size-4 shrink-0", active ? "text-accent-ink" : "text-text-muted")} aria-hidden="true" />
                                {entry.label}
                            </NavigationMenuTrigger>
                            <NavigationMenuContent className="absolute! z-[100] rounded-xl! border-hairline-strong! bg-surface-1! p-2 shadow-elev-overlay!">
                                <ul className={cn(
                                    "flex w-72 flex-col gap-1",
                                    entry.label === "Markets" && "max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain",
                                )}>
                                    {entry.items.map((item) => {
                                        const itemActive = isActive(item.href);
                                        const ItemIcon = getLeafIcon(item.href);

                                        return (
                                            <li key={item.href}>
                                                <NavigationMenuLink asChild active={itemActive} className="group flex min-h-14 flex-row items-start gap-2.5 rounded-lg px-2.5 py-2 text-text-primary hover:bg-surface-2 hover:text-text-primary focus:bg-surface-2 focus:text-text-primary data-[active=true]:bg-surface-2 data-[active=true]:text-text-primary">
                                                  <Link href={item.href} prefetch={item.href === "/economy" ? false : undefined}>
                                                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg border border-hairline bg-surface-1", itemActive ? "text-accent-ink" : "text-text-secondary")}><ItemIcon className="size-4" aria-hidden="true" /></span>
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block text-sm font-semibold">{item.label}</span>
                                                        {item.description && (
                                                            <span className="mt-0.5 block text-xs leading-snug text-text-secondary">
                                                                {item.description}
                                                            </span>
                                                        )}
                                                    </span>
                                                    <ArrowUpRight className="size-3.5 shrink-0 text-text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />
                                                  </Link>
                                                </NavigationMenuLink>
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
