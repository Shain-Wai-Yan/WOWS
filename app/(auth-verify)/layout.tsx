import React from "react";
import { getCurrentSession } from "@/lib/better-auth/session";
import { redirect } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";

export const dynamic = 'force-dynamic';

export default async function Layout({ children }: { children: React.ReactNode }) {
    // Cookie-gated: no session cookie means no Better Auth init / MongoDB call.
    const session = await getCurrentSession();

    // If already fully verified and logged in, redirect to home
    if (session?.user?.emailVerified) {
        redirect('/');
    }

    return <AuthShell wide>{children}</AuthShell>;
}
