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
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Bell, LineChart, LogOut, Settings, Star, type LucideIcon } from "lucide-react";
import { signOut } from "@/lib/actions/auth.actions";
import { ACCOUNT_NAV_ITEMS } from "@/lib/constants";
// User is a global ambient type (see types/global.d.ts)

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
const UserDropdown = ({ user }: { user: User | null }) => {
    const router = useRouter();

    if (!user) return null;

    const handleSignOut = async () => {
        await signOut();
        router.push("/sign-in");
    }

    const initial = user.name?.trim()?.[0]?.toUpperCase() ?? "?";

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    aria-label="Account menu"
                    className="flex h-9 items-center gap-2 px-1.5 hover:bg-tint-strong sm:px-2"
                >
                    <Avatar className="h-7 w-7">
                        <AvatarImage src="https://www.shainwaiyan.com/images/Shain%20Studio.png" alt="" />
                        <AvatarFallback className="bg-yellow-500 text-xs font-bold text-ink">
                            {initial}
                        </AvatarFallback>
                    </Avatar>
                    <span className="hidden max-w-[10ch] truncate text-sm font-medium text-gray-400 md:block">
                        {user.name}
                    </span>
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 text-gray-400">
                <DropdownMenuLabel className="font-normal">
                    <div className="flex items-center gap-3 py-1">
                        <Avatar className="h-9 w-9">
                            <AvatarImage src="https://www.shainwaiyan.com/images/Shain%20Studio.png" alt="" />
                            <AvatarFallback className="bg-yellow-500 text-sm font-bold text-ink">
                                {initial}
                            </AvatarFallback>
                        </Avatar>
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
                    return (
                        <DropdownMenuItem key={href} asChild className="cursor-pointer">
                            <Link href={href} className="flex items-center gap-2">
                                <Icon className="h-4 w-4" />
                                {label}
                            </Link>
                        </DropdownMenuItem>
                    );
                })}

                <DropdownMenuSeparator />
                <DropdownMenuItem
                    onClick={handleSignOut}
                    className="cursor-pointer font-medium text-gray-100 focus:text-red-400"
                >
                    <LogOut className="h-4 w-4" />
                    Sign out
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
export default UserDropdown
