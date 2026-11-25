'use client';

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Bell, LineChart, LogOut, Settings, Star, type LucideIcon } from "lucide-react";
import { signOut } from "@/lib/actions/auth.actions";
import { ACCOUNT_NAV_ITEMS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { TraderInsigniaIcon } from "@/components/customization/TraderInsignias";
import type { OwnerTraderProfileSettings } from "@/lib/paper-trading/types";

// User is a global ambient type (see types/global.d.ts)
// We extend it here locally for the component props since it receives traderProfile
type DropdownUser = User & {
    traderProfile?: OwnerTraderProfileSettings | null;
};

/**
 * Icons live here rather than on `ACCOUNT_NAV_ITEMS` so `lib/constants.ts`
 * stays free of React components — it is imported by server actions and route
 * handlers that have no business pulling in an icon library.
 */
const ACCOUNT_ICONS: Record<string, LucideIcon> = {
    "/trade": LineChart,
    "/watchlist": Star,
    "/alerts": Bell,
    "/settings": Settings,
};

/**
 * Account menu. It no longer embeds a duplicate copy of the site navigation
 * for small screens — MobileNav owns that below `lg`, and nav links nested in
 * a dropdown menu fought Radix's own keyboard handling.
 */
const UserDropdown = ({ user }: { user: DropdownUser | null }) => {
    const pathname = usePathname();

    if (!user) return null;

    const handleSignOut = async () => {
        try {
            const failure = await signOut();
            if (failure) {
                toast.error(failure.error);
                return;
            }
            window.location.replace("/sign-in");
        } catch {
            toast.error("Sign out failed. Please try again.");
        }
    }

    const initial = user.name?.trim()?.[0]?.toUpperCase() ?? "?";

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    aria-label={`Account menu for ${user.name}`}
                    className="flex h-9 items-center gap-2 rounded-xl neu-btn px-2 sm:px-2.5 transition-all text-gray-100"
                >
                    {user.traderProfile?.insignia ? (
                        <div className="flex h-7 w-7 items-center justify-center shrink-0">
                            <TraderInsigniaIcon
                                id={user.traderProfile.insignia}
                                size={28}
                                aura={user.traderProfile.theme}
                            />
                        </div>
                    ) : (
                        <Avatar className="h-7 w-7 ring-1 ring-hairline-strong ring-offset-1 ring-offset-surface-0">
                            <AvatarImage src="https://www.shainwaiyan.com/images/Shain%20Studio.png" alt="" />
                            <AvatarFallback className="bg-yellow-500 text-xs font-bold text-ink">
                                {initial}
                            </AvatarFallback>
                        </Avatar>
                    )}
                    <span className="hidden max-w-[10ch] truncate text-sm font-semibold text-gray-200 md:block">
                        {user.name}
                    </span>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 rounded-2xl neu-card p-2 text-gray-400 z-[100]">
                <DropdownMenuLabel className="rounded-xl neu-inset-sm font-normal p-2 mb-1">
                    <div className="flex items-center gap-3 px-1 py-2">
                        {user.traderProfile?.insignia ? (
                            <div className="flex h-9 w-9 items-center justify-center shrink-0">
                                <TraderInsigniaIcon
                                    id={user.traderProfile.insignia}
                                    size={36}
                                    aura={user.traderProfile.theme}
                                />
                            </div>
                        ) : (
                            <Avatar className="h-9 w-9">
                                <AvatarImage src="https://www.shainwaiyan.com/images/Shain%20Studio.png" alt="" />
                                <AvatarFallback className="bg-yellow-500 text-sm font-bold text-ink">
                                    {initial}
                                </AvatarFallback>
                            </Avatar>
                        )}
                        <div className="flex min-w-0 flex-col">
                            <span className="truncate text-sm font-medium text-gray-100">
                                {user.name}
                            </span>
                            <span className="truncate text-xs text-gray-500">{user.email}</span>
                        </div>
                    </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                {ACCOUNT_NAV_ITEMS.map(({ href, label }) => {
                    const Icon = ACCOUNT_ICONS[href] ?? LineChart;
                    const active = pathname === href || pathname.startsWith(`${href}/`);
                    return (
                        <DropdownMenuItem key={href} asChild className={cn("h-10 cursor-pointer rounded-lg", active && "bg-tint-strong text-gray-100")}>
                            <Link href={href} className="flex items-center gap-2">
                                <Icon className={cn("h-4 w-4", active ? "text-accent-ink" : "text-gray-500")} />
                                {label}
                            </Link>
                        </DropdownMenuItem>
                    );
                })}

                <DropdownMenuSeparator />
                <DropdownMenuItem
                    onClick={handleSignOut}
                    className="h-10 cursor-pointer rounded-lg font-medium text-gray-100 focus:bg-red-500/10 focus:text-red-400"
                >
                    <LogOut className="h-4 w-4" />
                    Sign out
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
export default UserDropdown
