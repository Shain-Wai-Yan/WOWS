"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/better-auth/client";

export default function HomeSessionRedirect() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const signedIn = Boolean(session?.user);

  useEffect(() => {
    if (!isPending && signedIn) router.replace("/dashboard");
  }, [isPending, router, signedIn]);

  return null;
}
