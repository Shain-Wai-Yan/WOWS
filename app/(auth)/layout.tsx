import React from "react";
import Link from "next/link";
import Image from "next/image";
import { getAuth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export const dynamic = 'force-dynamic';

const Layout = async ({ children }: { children: React.ReactNode }) => {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });

    if (session?.user) redirect('/');

    return (
        // `min-h-dvh` rather than `min-h-screen`: on mobile browsers `100vh`
        // includes the collapsing address bar, which pushed the submit button
        // below the fold.
        <main className="flex min-h-dvh bg-gray-900">
            {/* LEFT SIDE: Auth Form */}
            <section className="z-20 flex w-full flex-col items-center justify-center bg-gray-900 px-5 py-8 pb-safe-4 sm:px-6 sm:py-12 lg:w-1/2 lg:px-16">
                <div className="w-full max-w-md">
                    <Link href="/" className="mb-8 flex items-center gap-3 sm:mb-10 lg:mb-12">
                        <Image
                            src="/assets/icons/wolf-logo.png"
                            alt=""
                            width={40}
                            height={40}
                            priority
                            className="h-9 w-9 sm:h-10 sm:w-10"
                        />
                        <span className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">WOWS</span>
                    </Link>

                    <div>{children}</div>

                    <p className="mt-8 text-center text-xs text-gray-500 sm:text-sm">
                        Your data is stored securely and never shared
                    </p>
                </div>
            </section>

            {/* RIGHT SIDE: Full Background Image */}
            <section className="relative hidden overflow-hidden border-l border-white/[0.06] lg:flex lg:w-1/2">
                <Image
                    src="/assets/images/dashboard.png"
                    alt="WOWS dashboard preview"
                    fill
                    priority
                    sizes="50vw"
                    className="object-cover object-center"
                />

                {/* Fades the image into the dark theme */}
                <div className="absolute inset-0 z-10 bg-gradient-to-r from-gray-900 via-transparent to-transparent" />
                <div className="absolute inset-0 z-10 bg-black/20" />
            </section>
        </main>
    );
};

export default Layout;