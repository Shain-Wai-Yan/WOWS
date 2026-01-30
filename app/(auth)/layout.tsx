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
        <main className="flex min-h-screen bg-gray-900">
            {/* LEFT SIDE: Auth Form */}
            <section className="w-full lg:w-1/2 flex flex-col items-center justify-center px-6 lg:px-16 py-12 z-20 bg-gray-900">
                <div className="w-full max-w-md">
                    <Link href="/" className="flex items-center gap-3 mb-12">
                        <Image 
                            src="/assets/icons/wolf-logo.svg" 
                            alt="WOWS" 
                            width={40} 
                            height={40} 
                            className='h-10 w-10' 
                        />
                        <span className="text-3xl font-bold text-gray-100 tracking-tight">WOWS</span>
                    </Link>

                    <div>{children}</div>

                    <p className="text-sm text-gray-500 mt-8 text-center">
                        Your data is stored locally and never shared
                    </p>
                </div>
            </section>

            {/* RIGHT SIDE: Full Background Image */}
            <section className="hidden lg:flex lg:w-1/2 relative overflow-hidden border-l border-gray-800">
                {/* The Background Image */}
                <Image 
                    src="/assets/images/dashboard.png" 
                    alt="Dashboard Preview" 
                    fill
                    priority
                    className="object-cover object-center" 
                />

                {/* Overlay Gradient: Fades the image into the dark theme */}
                <div className="absolute inset-0 bg-gradient-to-r from-gray-900 via-transparent to-transparent z-10" />
                
                {/* Optional: Subtle Vignette to keep focus on the UI */}
                <div className="absolute inset-0 bg-black/20 z-10" />
            </section>
        </main>
    );
};

export default Layout;