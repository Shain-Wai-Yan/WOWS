import Link from "next/link";
import Image from "next/image";
import NavItems from "@/components/NavItems";
import UserDropdown from "@/components/UserDropdown";
import {searchStocks} from "@/lib/actions/finnhub.actions";
import { User } from "@/types"; // Declare the User variable
import { Button } from "@/components/ui/button";

const Header = async ({ user }: { user: User | null }) => {
    const initialStocks = await searchStocks();

    return (
        <header className="sticky top-0 header">
            <div className="container header-wrapper">
                <Link href="/" className="flex items-center gap-2">
                    <Image src="/assets/icons/wolf-logo.svg" alt="WOWS" width={32} height={32} className="h-8 w-8" />
                    <span className="text-2xl font-bold text-gray-100 tracking-tight">WOWS</span>
                </Link>
                <nav className="hidden sm:block">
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
