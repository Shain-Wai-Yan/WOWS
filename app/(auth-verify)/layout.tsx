import React from "react";
import { getAuth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";

export const dynamic = 'force-dynamic';

export default async function Layout({ children }: { children: React.ReactNode }) {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });

    // If already fully verified and logged in, redirect to home
    if (session?.user?.emailVerified) {
        redirect('/');
    }

    return <AuthShell wide>{children}</AuthShell>;
}
