import Link from "next/link";
import Image from "next/image";
import NavItems from "@/components/NavItems";
import UserDropdown from "@/components/UserDropdown";
import {searchStocks} from "@/lib/actions/finnhub.actions";
import { Button } from "@/components/ui/button";
import { MobileNav } from "./MobileNav";

const Header = async ({ user }: { user: User | null }) => {
    const initialStocks = await searchStocks();

    return (
        <header className="sticky top-0 z-[100] w-full border-b border-white/5 bg-zinc-950/80 backdrop-blur-md shadow-sm">
            <div className="container mx-auto flex h-16 items-center justify-between px-4 md:px-8">
                <div className="flex items-center gap-2 md:gap-4">
                    <MobileNav initialStocks={initialStocks} />
                    <Link href="/" className="flex items-center gap-2 shrink-0">
                        <Image src="/assets/icons/wolf-logo.png" alt="WOWS" width={48} height={48} className="h-12 w-12" />
                        <span className="text-2xl font-bold text-gray-100 tracking-tight hidden lg:block">WOWS</span>
                    </Link>
                </div>
                <nav className="hidden sm:flex items-center">
                    <NavItems initialStocks={initialStocks} />
                </nav>

                {user ? (
                    <UserDropdown user={user} initialStocks={initialStocks} />
                ) : (
                    <div className="flex gap-2">
                        <Button variant="ghost" asChild className="text-gray-400 hover:text-yellow-500">
                            <Link href="/sign-in">Sign In</Link>
                        </Button>
                        <Button asChild className="bg-yellow-500 hover:bg-yellow-600 text-black font-bold">
                            <Link href="/sign-up">Sign Up</Link>
                        </Button>
                    </div>
                )}
            </div>
        </header>
    )
}
export default Header
