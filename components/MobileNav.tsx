"use client";

import { useState } from "react";
import { ChevronDown, LogIn, Menu, SlidersHorizontal } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import NavItems from "./NavItems";
import Link from "next/link";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";
import StyleToggle from "@/components/StyleToggle";
import { authClient } from "@/lib/better-auth/client";

export function MobileNav() {
  // Controlled so tapping a destination closes the sheet — it used to stay
  // open over the page you had just navigated to.
  const [open, setOpen] = useState(false);
  const { data: session, isPending } = authClient.useSession();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Open menu"
          className="grid size-10 shrink-0 place-items-center rounded-lg text-text-secondary transition-colors hover:bg-surface-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="flex w-[min(22rem,92vw)] flex-col gap-0 border-r border-hairline-strong bg-surface-1 px-0 pt-safe shadow-elev-overlay lg:hidden"
      >
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <SheetDescription className="sr-only">Browse WOWS and change your display settings.</SheetDescription>
        <div className="border-b border-hairline px-4 py-4">
          <Link
            href="/"
            onClick={() => setOpen(false)}
            className="flex min-h-9 w-fit items-center gap-2 rounded-lg text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink"
          >
            <Logo className="h-6" />
            <span className="text-xl font-bold tracking-tight">WOWS</span>
          </Link>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-4" aria-label="Main navigation">
          <NavItems
            orientation="vertical"
            onNavigate={() => setOpen(false)}
          />
        </nav>

        <div className="mt-auto shrink-0 space-y-0.5 border-t border-hairline bg-surface-1 px-3 pt-2 pb-safe-4">
          {!isPending && !session?.user && (
            <Link href="/sign-in" onClick={() => setOpen(false)} className="flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-text-primary hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent-ink">
              <LogIn className="size-4 text-accent-ink" aria-hidden />
              Sign in
            </Link>
          )}
          <details className="group">
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg px-2 text-sm font-semibold text-text-primary hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent-ink [&::-webkit-details-marker]:hidden">
              <SlidersHorizontal className="size-4 text-accent-ink" aria-hidden />
              <span className="flex-1">Display settings</span>
              <ChevronDown className="size-4 text-text-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="space-y-2.5 px-1 pt-2 pb-1">
              <div>
                <p className="mb-1 text-xs font-medium text-text-secondary">Appearance</p>
                <ThemeToggle variant="full" className="[&>button]:px-1.5" />
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-text-secondary">Interface style</p>
                <StyleToggle variant="full" className="[&>button]:px-1.5" />
              </div>
            </div>
          </details>
        </div>
      </SheetContent>
    </Sheet>
  );
}
