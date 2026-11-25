import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signInHref } from "@/lib/config/auth-return";
import { getProfile } from "@/lib/actions/profile.actions";
import SettingsView from "@/components/settings/SettingsView";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Account Settings",
  description: "Manage your WOWS profile, email preferences, password and account.",
  path: "/settings",
  noindex: true,
});
export const dynamic = "force-dynamic";

const SettingsPage = async () => {
  const profile = await getProfile();

  // The middleware already gates this route, but actions re-check the session
  // independently and so does this — the two-layer rule the rest of the app
  // follows.
  if (!profile) redirect(signInHref("/settings"));

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 pb-16 sm:px-6 sm:py-10">
      <header className="mb-6 sm:mb-8">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
          Account settings
        </h1>
        <p className="mt-1.5 text-sm text-gray-400">
          Signed in as <span className="text-gray-100">{profile.email}</span>
        </p>
      </header>

      <SettingsView profile={profile} />
    </div>
  );
};

export default SettingsPage;
