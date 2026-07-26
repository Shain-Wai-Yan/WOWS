"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import NavItems from "./NavItems";
import Link from "next/link";
import Image from "next/image";

export function MobileNav({ initialStocks }: { initialStocks: StockWithWatchlistStatus[] }) {
  // Controlled so tapping a destination closes the sheet — it used to stay
  // open over the page you had just navigated to.
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Open menu"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-white/5 hover:text-gray-100 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="flex w-[min(20rem,85vw)] flex-col gap-0 border-r border-white/[0.06] bg-gray-900 px-0 pt-safe lg:hidden"
      >
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <SheetDescription className="sr-only">Navigate around the WOWS Stock Analyzer app.</SheetDescription>

        <Link
          href="/"
          onClick={() => setOpen(false)}
          className="mx-4 mb-2 mt-5 flex items-center gap-2.5"
        >
          <Image src="/assets/icons/wolf-logo.png" alt="" width={36} height={36} className="h-9 w-9" />
          <span className="text-xl font-bold tracking-tight text-gray-100">WOWS</span>
        </Link>

        <p className="mx-4 mb-4 text-xs text-gray-500">Market terminal</p>

        <nav className="flex-1 overflow-y-auto px-2 pb-6" aria-label="Main">
          <NavItems
            initialStocks={initialStocks}
            orientation="vertical"
            onNavigate={() => setOpen(false)}
          />
        </nav>
      </SheetContent>
    </Sheet>
  );
}
