import React from "react";
import { getAuth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AuthShell from "@/components/auth/AuthShell";
import { GoogleAuthAvailabilityProvider } from "@/components/auth/GoogleAuthAvailability";
import { getGoogleOAuthConfig } from "@/lib/better-auth/google-oauth";

export const dynamic = 'force-dynamic';

const Layout = async ({ children }: { children: React.ReactNode }) => {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });

    if (session?.user) redirect('/');

    return (
        <GoogleAuthAvailabilityProvider enabled={getGoogleOAuthConfig() !== null}>
            <AuthShell>{children}</AuthShell>
        </GoogleAuthAvailabilityProvider>
    );
};

export default Layout;
