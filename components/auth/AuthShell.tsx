import React from "react";
import Link from "next/link";
import Image from "next/image";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";

/** Shared visual shell for sign-in, registration, email verification, and account recovery. */
export default function AuthShell({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  if (wide) {
    return (
      <main className="relative flex min-h-dvh flex-col bg-gray-900 text-gray-100">
        <header className="relative z-30 flex items-center justify-between border-b border-hairline/60 px-6 py-5 sm:px-10 lg:px-16">
          <Link href="/" className="flex items-center gap-3 transition-opacity hover:opacity-90">
            <Logo priority className="h-7 sm:h-8" />
            <span className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">WOWS</span>
          </Link>
          <div className="pt-safe">
            <ThemeToggle />
          </div>
        </header>

        <section className="relative z-20 flex flex-1 flex-col items-center px-4 py-8 sm:px-6 lg:px-12 overflow-y-auto">
          <div className="w-full max-w-5xl shrink-0 my-auto">
            {children}
          </div>
        </section>

        <footer className="border-t border-hairline/40 py-6 text-center text-xs text-gray-500 sm:text-sm">
          Your data is stored securely and never shared
        </footer>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh bg-gray-900">
      <div className="absolute right-4 top-4 z-30 pt-safe sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      <section className="z-20 flex w-full flex-col items-center bg-gray-900 px-5 py-8 pb-safe-4 sm:px-6 sm:py-12 lg:w-1/2 lg:px-16 overflow-y-auto">
        <div className="w-full max-w-md shrink-0 my-auto">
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
