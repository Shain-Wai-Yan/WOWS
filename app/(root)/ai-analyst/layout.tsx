import { getAuth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import React from "react";

export const dynamic = 'force-dynamic';

const AIAnalystLayout = async ({ children }: { children: React.ReactNode }) => {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });

    // Redirect to sign-in if user is not authenticated
    if (!session?.user) {
        redirect('/sign-in');
    }

    return <>{children}</>;
};

export default AIAnalystLayout;
