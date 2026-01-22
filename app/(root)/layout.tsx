import Header from "@/components/Header";
import { getAuth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import React from "react";

export const dynamic = 'force-dynamic';

const Layout = async ({ children }: { children : React.ReactNode }) => {
    const auth = await getAuth();
    // Use 'await headers()' to ensure the session is stable for the server render
    const session = await auth.api.getSession({ headers: await headers() });

    if(!session?.user) redirect('/sign-in');

    const user = {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
    }

    return (
        // Adding the warning here stops the specific error in your logs
        <main className="min-h-screen text-gray-400" suppressHydrationWarning>
            <Header user={user} />
            <div className="container py-10">
                {children}
            </div>
        </main>
    )
}

export default Layout;