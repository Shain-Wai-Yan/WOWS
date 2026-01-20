import React from "react"
import Link from "next/link";
import Image from "next/image";
import {getAuth} from "@/lib/better-auth/auth";
import {headers} from "next/headers";
import {redirect} from "next/navigation";

export const dynamic = 'force-dynamic';

const Layout = async ({ children }: { children : React.ReactNode }) => {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() })

    if(session?.user) redirect('/')

    return (
        <main className="flex min-h-screen bg-gray-900">
            <section className="w-full lg:w-1/2 flex flex-col items-center justify-center px-6 lg:px-16 py-12">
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

            <section className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-gray-800 to-gray-900 items-center justify-center p-12 relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-yellow-500/5 to-transparent" />
                <div className="relative z-10 max-w-lg">
                    <Image 
                        src="/assets/images/dashboard.png" 
                        alt="Dashboard Preview" 
                        width={1440} 
                        height={1150} 
                        className="rounded-xl border-4 border-gray-700/50 shadow-2xl" 
                    />
                </div>
            </section>
        </main>
    )
}
export default Layout
