"use client";

import { Menu } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import NavItems from "./NavItems";
import Link from "next/link";
import Image from "next/image";

export function MobileNav({ initialStocks }: { initialStocks: StockWithWatchlistStatus[] }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <button className="sm:hidden p-2 -ml-2 text-gray-400 hover:text-white transition-colors">
          <Menu className="h-6 w-6" />
          <span className="sr-only">Toggle mobile menu</span>
        </button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[280px] bg-zinc-950 border-r border-white/5 sm:hidden flex flex-col pt-6 px-4">
        <SheetTitle className="sr-only">Mobile Navigation</SheetTitle>
        <SheetDescription className="sr-only">Navigate around the WOWS Stock Analyzer app.</SheetDescription>
        <Link href="/" className="flex items-center gap-2 mb-8 px-2">
            <Image src="/assets/icons/wolf-logo.png" alt="WOWS" width={32} height={32} className="h-8 w-8" />
            <span className="text-2xl font-bold text-gray-100 tracking-tight">WOWS</span>
        </Link>
        <div className="flex flex-col gap-4">
          <NavItems initialStocks={initialStocks} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
