"use client";

import { useState } from "react";
import { Menu, PanelTop } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import NavItems from "./NavItems";
import Link from "next/link";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";
import StyleToggle from "@/components/StyleToggle";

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
          className="flex h-9 w-9 items-center justify-center rounded-xl neu-btn text-zinc-400 transition-all hover:text-gray-100 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="flex w-[min(22rem,88vw)] flex-col gap-0 border-r border-[var(--neu-rim-dark)] neu-surface px-0 pt-safe shadow-elev-overlay lg:hidden"
      >
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <SheetDescription className="sr-only">Navigate around the WOWS Stock Analyzer app.</SheetDescription>

        <div className="border-b border-[var(--neu-rim-dark)] px-5 pb-5 pt-5">
          <Link
            href="/"
            onClick={() => setOpen(false)}
            className="neu-btn flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 w-fit"
          >
            <Logo className="h-6" />
            <span className="text-xl font-bold tracking-tight text-gray-100">WOWS</span>
          </Link>
          <div className="mt-4 flex items-center gap-2 text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-gray-500">
            <span className="flex h-5 w-5 items-center justify-center rounded-md neu-inset-sm text-accent-ink">
              <PanelTop className="h-3 w-3" aria-hidden="true" />
            </span>
            Market terminal
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-6 pt-4" aria-label="Main">
          <NavItems
            initialStocks={initialStocks}
            orientation="vertical"
            onNavigate={() => setOpen(false)}
          />
        </nav>

        {/* Pinned to the bottom of the sheet: the header's compact toggle is
            hidden below sm, so this is the only theme control on a phone. */}
        <div className="mt-auto border-t border-[var(--neu-rim-dark)] px-4 py-4 pb-safe-4 space-y-3">
          <div>
            <p className="mb-2 text-xs font-medium text-gray-500">Interface Style</p>
            <StyleToggle variant="full" />
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-gray-500">Appearance</p>
            <ThemeToggle variant="full" />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
