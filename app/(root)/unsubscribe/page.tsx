import type { Metadata } from "next";
import Link from "next/link";
import { verifyUnsubscribeToken } from "@/lib/unsubscribe-token";
import { setDailyDigestOptOut } from "@/lib/user-store";
import { Button } from "@/components/ui/button";
import { MailCheck, MailX } from "lucide-react";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Unsubscribe",
  description: "Stop receiving the WOWS daily market digest.",
  path: "/unsubscribe",
  noindex: true,
});

/**
 * Unsubscribe confirmation.
 *
 * Deliberately a form POST rather than a link that acts on GET. Mail clients
 * and corporate security scanners prefetch links in email; if the GET itself
 * unsubscribed, a scanner opening the message would silently opt the user out
 * of a digest they never chose to leave.
 */
const UnsubscribePage = async ({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; done?: string }>;
}) => {
  const params = await searchParams;
  const userId = verifyUnsubscribeToken(params.token);

  async function confirm(formData: FormData) {
    "use server";

    const id = verifyUnsubscribeToken(String(formData.get("token") ?? ""));
    if (!id) return;

    await setDailyDigestOptOut(id, true);
    const { redirect } = await import("next/navigation");
    redirect("/unsubscribe?done=1");
  }

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-16 sm:px-6 sm:py-24">
      <div className="panel p-6 sm:p-8">
        <span
          className={`mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-hairline ${
            params.done ? "bg-green-500/10 text-green-400" : "bg-surface-2 text-accent-ink"
          }`}
        >
          {params.done ? (
            <MailCheck className="h-5 w-5" aria-hidden />
          ) : (
            <MailX className="h-5 w-5" aria-hidden />
          )}
        </span>

        {params.done ? (
          <>
            <h1 className="text-2xl font-bold tracking-tight text-gray-100">
              You&apos;re unsubscribed
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-gray-400">
              You won&apos;t receive the daily market digest any more. Account email — things
              like security notices — will still reach you.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-gray-400">
              Changed your mind? You can turn the digest back on any time in your{" "}
              <Link href="/settings" className="text-accent-ink underline underline-offset-2">
                account settings
              </Link>
              .
            </p>
          </>
        ) : !userId ? (
          <>
            <h1 className="text-2xl font-bold tracking-tight text-gray-100">This link isn&apos;t valid</h1>
            <p className="mt-3 text-sm leading-relaxed text-gray-400">
              The unsubscribe link is missing or has been altered. You can still turn the
              digest off directly in your{" "}
              <Link href="/settings" className="text-accent-ink underline underline-offset-2">
                account settings
              </Link>
              .
            </p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold tracking-tight text-gray-100">Unsubscribe from the daily digest?</h1>
            <p className="mt-3 text-sm leading-relaxed text-gray-400">
              You&apos;ll stop receiving the daily market summary. Account email — things like
              security notices — will keep coming.
            </p>
            <form action={confirm} className="mt-6 flex flex-col gap-3 sm:flex-row">
              <input type="hidden" name="token" value={params.token} />
              <Button
                type="submit"
                className="h-11 bg-yellow-500 px-6 text-sm font-bold text-ink hover:bg-yellow-400"
              >
                Yes, unsubscribe
              </Button>
              <Button
                asChild
                variant="ghost"
                className="h-11 px-6 text-sm text-gray-400 hover:bg-tint-strong hover:text-gray-100"
              >
                <Link href="/">Keep receiving it</Link>
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default UnsubscribePage;
