"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/better-auth/client";
import { getOAuthErrorMessage } from "@/lib/better-auth/oauth-errors";
import { useGoogleAuthAvailable } from "./GoogleAuthAvailability";

type GoogleSignInButtonProps = {
  callbackURL: string;
  errorCallbackURL: string;
};

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5">
      <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.91h5.38a4.6 4.6 0 0 1-2 3.02v2.54h3.24c1.9-1.75 2.98-4.33 2.98-7.4Z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.62-2.42l-3.24-2.54c-.9.6-2.05.96-3.38.96-2.61 0-4.82-1.76-5.61-4.13H3.04v2.62A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.39 13.87A6.02 6.02 0 0 1 6.07 12c0-.65.11-1.28.32-1.87V7.51H3.04A10 10 0 0 0 2 12c0 1.61.39 3.14 1.04 4.49l3.35-2.62Z" />
      <path fill="#EA4335" d="M12 6c1.47 0 2.79.51 3.83 1.5l2.87-2.87A9.64 9.64 0 0 0 12 2a10 10 0 0 0-8.96 5.51l3.35 2.62C7.18 7.76 9.39 6 12 6Z" />
    </svg>
  );
}

export default function GoogleSignInButton({
  callbackURL,
  errorCallbackURL,
}: GoogleSignInButtonProps) {
  const router = useRouter();
  const enabled = useGoogleAuthAvailable();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const handledError = useRef<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const oauthError = searchParams.get("error");

  useEffect(() => {
    if (!oauthError) {
      handledError.current = null;
      return;
    }
    if (handledError.current === oauthError) return;
    handledError.current = oauthError;
    toast.error(getOAuthErrorMessage(oauthError));

    const cleaned = new URLSearchParams(searchParams.toString());
    cleaned.delete("error");
    cleaned.delete("error_description");
    const query = cleaned.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [oauthError, pathname, router, searchParams]);

  const signInWithGoogle = async () => {
    if (!enabled || isPending) return;
    setIsPending(true);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL,
        errorCallbackURL,
      });

      if (result.error) {
        toast.error(getOAuthErrorMessage(result.error.code));
        setIsPending(false);
      }
    } catch {
      toast.error(getOAuthErrorMessage(null));
      setIsPending(false);
    }
  };

  if (!enabled) return null;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-hairline" />
        <span className="text-xs font-medium uppercase tracking-wider text-gray-500">
          or
        </span>
        <span className="h-px flex-1 bg-hairline" />
      </div>

      <Button
        type="button"
        variant="outline"
        disabled={isPending}
        onClick={signInWithGoogle}
        className="h-12 w-full cursor-pointer rounded-lg border-hairline bg-surface-2 text-base font-semibold text-gray-100 hover:bg-tint-strong hover:text-gray-100"
      >
        {isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <GoogleMark />}
        {isPending ? "Connecting to Google…" : "Continue with Google"}
      </Button>

    </div>
  );
}
