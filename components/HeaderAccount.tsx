"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import UserDropdown from "@/components/UserDropdown";
import { authClient } from "@/lib/better-auth/client";
import { getProfile, type UserProfile } from "@/lib/actions/profile.actions";
import useHydrated from "@/hooks/useHydrated";

export default function HeaderAccount() {
  const hydrated = useHydrated();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profilePending, setProfilePending] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const sessionUserId = session?.user?.id;

  useEffect(() => {
    let cancelled = false;
    if (!sessionUserId) {
      setProfile(null);
      setProfilePending(false);
      setProfileLoaded(false);
      return () => { cancelled = true; };
    }
    setProfilePending(true);
    setProfileLoaded(false);
    void getProfile().then((nextProfile) => {
      if (!cancelled) setProfile(nextProfile);
    }).finally(() => {
      if (!cancelled) {
        setProfilePending(false);
        setProfileLoaded(true);
      }
    });
    return () => { cancelled = true; };
  }, [sessionUserId]);

  const user = session?.user
    ? {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        traderProfile: profile?.traderProfile
      }
    : null;

  // Better Auth may have a warm browser cache on the very first client render,
  // while SSR always starts without it. Keep the server skeleton through
  // React's hydration snapshot, then reveal the cached account state.
  if (!hydrated || sessionPending || (session?.user && (profilePending || !profileLoaded))) {
    return (
      <div
        className="flex h-9 w-9 items-center rounded-xl border border-hairline bg-surface-2/50 px-1.5 sm:w-[7.25rem] sm:gap-2 sm:px-2"
        role="status"
        aria-label="Loading account"
      >
        <span className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-tint-strong" />
        <span className="hidden h-3 w-14 animate-pulse rounded bg-tint-strong sm:block" />
      </div>
    );
  }

  if (user) return <UserDropdown user={user} />;

  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <Button variant="ghost" asChild className="hidden h-9 px-2.5 text-sm text-gray-400 hover:bg-tint-strong hover:text-accent-ink sm:inline-flex sm:px-3">
        <Link href="/sign-in">Sign in</Link>
      </Button>
      <Button asChild className="h-9 rounded-lg bg-gradient-to-b from-brand-300 to-brand-500 px-2.5 text-sm font-bold text-ink shadow-elev-1 hover:from-brand-400 hover:to-brand-600 sm:px-3">
        <Link href="/sign-up">
          <span className="sm:hidden">Join</span>
          <span className="hidden sm:inline">Sign up</span>
        </Link>
      </Button>
    </div>
  );
}
