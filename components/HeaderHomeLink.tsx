"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { authClient } from "@/lib/better-auth/client";
import useHydrated from "@/hooks/useHydrated";

export default function HeaderHomeLink({ children }: { children: ReactNode }) {
    const hydrated = useHydrated();
    const { data: session } = authClient.useSession();

    return (
        <Link
            href={hydrated && session?.user ? "/dashboard" : "/"}
            prefetch={false}
            className="group flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-0.5 text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink sm:gap-2"
            aria-label="WOWS Market terminal home"
        >
            {children}
        </Link>
    );
}
