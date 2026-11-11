import React from "react";
import { getCurrentSession } from "@/lib/better-auth/session";
import { redirect } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";
import { GoogleAuthAvailabilityProvider } from "@/components/auth/GoogleAuthAvailability";
import { getGoogleOAuthConfig } from "@/lib/better-auth/google-oauth";

export const dynamic = 'force-dynamic';

const Layout = async ({ children }: { children: React.ReactNode }) => {
    // Cookie-gated: anonymous visitors (and bots) hitting /sign-in or /sign-up
    // skip Better Auth init and the MongoDB round trip entirely.
    const session = await getCurrentSession();

    if (session?.user) redirect('/');

    return (
        <GoogleAuthAvailabilityProvider enabled={getGoogleOAuthConfig() !== null}>
            <AuthShell>{children}</AuthShell>
        </GoogleAuthAvailabilityProvider>
    );
};

export default Layout;
