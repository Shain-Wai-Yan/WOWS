import React from "react";
import Link from "next/link";
import Image from "next/image";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";

/** Shared visual shell for sign-in, registration, and account recovery. */
export default function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh bg-gray-900">
      <div className="absolute right-4 top-4 z-30 pt-safe sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      <section className="z-20 flex w-full flex-col items-center justify-center bg-gray-900 px-5 py-8 pb-safe-4 sm:px-6 sm:py-12 lg:w-1/2 lg:px-16">
        <div className="w-full max-w-md">
          <Link href="/" className="mb-8 flex items-center gap-3 sm:mb-10 lg:mb-12">
            <Logo priority className="h-7 sm:h-8" />
            <span className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">WOWS</span>
          </Link>

          <div>{children}</div>

          <p className="mt-8 text-center text-xs text-gray-500 sm:text-sm">
            Your data is stored securely and never shared
          </p>
        </div>
      </section>

      <section className="relative hidden overflow-hidden border-l border-hairline lg:flex lg:w-1/2">
        <Image
          src="/assets/images/auth-hero.webp"
          alt=""
          fill
          priority
          sizes="50vw"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 z-10 bg-gradient-to-r from-gray-900 via-transparent to-transparent" />
        <div className="absolute inset-0 z-10 bg-black/20" />
      </section>
    </main>
  );
}
