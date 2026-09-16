'use client';

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import InputField from "@/components/forms/InputField";
import SelectField from "@/components/forms/SelectField";
import { CountrySelectField } from "@/components/forms/CountrySelectField";
import {
  INVESTMENT_GOALS,
  PREFERRED_INDUSTRIES,
  RISK_TOLERANCE_OPTIONS,
} from "@/lib/constants";
import {
  updateProfile,
  updateEmailPreferences,
  changePassword,
  deleteAccount,
  updateTraderProfile,
  type UserProfile,
} from "@/lib/actions/profile.actions";
import { signOut } from "@/lib/actions/auth.actions";



/**
 * Account settings.
 *
 * The profile form reuses the same field components and option constants as
 * the sign-up form on purpose: these are the same four answers, and letting
 * them drift would mean a user editing a value they can no longer select.
 */

import TraderCustomizationForm from "@/components/customization/TraderCustomizationForm";

function TraderIdentityTab({ profile, onSaved }: { profile: UserProfile; onSaved: () => void }) {
  return (
    <Section
      title="Trader Identity"
      description="Personalize your public profile on the trading leaderboard. Choose your character avatar, tactical aura, and set your manifesto."
    >
      <TraderCustomizationForm
        currentInsignia={profile.traderProfile?.insignia || "cyber-shield"}
        currentBio={profile.traderProfile?.bio || ""}
        currentTheme={profile.traderProfile?.theme || "emerald"}
        traderName={profile.name}
        traderPublicId={profile.traderProfile?.publicId || ""}
        rank={0}
        currentIsPublic={profile.traderProfile?.isPublic ?? true}
        onCustomizationSaved={onSaved}
      />
    </Section>
  );
};

type ProfileFormData = {
  name: string;
  country: string;
  investmentGoals: string;
  riskTolerance: string;
  preferredIndustry: string;
};

type PasswordFormData = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="panel p-5 sm:p-6">
      <h2 className="text-base font-semibold tracking-tight text-gray-100">{title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-gray-400">{description}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function SettingsView({ profile }: { profile: UserProfile }) {
  const router = useRouter();

  return (
    <Tabs defaultValue="profile">
      <TabsList className="w-full justify-start gap-1 overflow-x-auto rounded-xl border border-hairline bg-surface-2 p-1 no-scrollbar">
        {[
          { value: "profile", label: "Profile" },
          { value: "trader-profile", label: "Trader Identity" },
          { value: "preferences", label: "Preferences" },
          { value: "security", label: "Security" },
          { value: "danger", label: "Danger zone" },
        ].map(({ value, label }) => (
          <TabsTrigger
            key={value}
            value={value}
            className="shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-medium text-gray-400 transition-colors data-[state=active]:bg-surface-1 data-[state=active]:text-gray-100 data-[state=active]:shadow-elev-1"
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="profile" className="mt-5">
        <ProfileTab profile={profile} onSaved={() => router.refresh()} />
      </TabsContent>

      <TabsContent value="trader-profile" className="mt-5">
        <TraderIdentityTab profile={profile} onSaved={() => router.refresh()} />
      </TabsContent>

      <TabsContent value="preferences" className="mt-5">
        <PreferencesTab profile={profile} />
      </TabsContent>

      <TabsContent value="security" className="mt-5">
        <SecurityTab />
      </TabsContent>

      <TabsContent value="danger" className="mt-5">
        <DangerTab />
      </TabsContent>
    </Tabs>
  );
};

const ProfileTab = ({ profile, onSaved }: { profile: UserProfile; onSaved: () => void }) => {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormData>({
    // Accounts created before these fields were persisted have none of them,
    // so each falls back to the same default the sign-up form uses rather than
    // rendering an empty select.
    defaultValues: {
      name: profile.name ?? "",
      country: profile.country ?? "US",
      investmentGoals: profile.investmentGoals ?? "Growth",
      riskTolerance: profile.riskTolerance ?? "Medium",
      preferredIndustry: profile.preferredIndustry ?? "Technology",
    },
    mode: "onBlur",
  });

  const onSubmit = async (data: ProfileFormData) => {
    const result = await updateProfile(data);
    if (result.success) {
      toast.success("Profile saved");
      onSaved();
    } else {
      toast.error(result.error ?? "Could not save your profile");
    }
  };

  return (
    <Section
      title="Your profile"
      description="Used to personalise Schema's answers and the emails we send you."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <InputField
          name="name"
          label="Full name"
          placeholder="John Doe"
          register={register}
          error={errors.name}
          validation={{ required: "Full name is required", minLength: 2 }}
        />

        <CountrySelectField
          name="country"
          label="Country"
          control={control}
          error={errors.country}
          required
        />

        <SelectField
          name="investmentGoals"
          label="Investment goals"
          placeholder="Select your investment goal"
          options={INVESTMENT_GOALS}
          control={control}
          error={errors.investmentGoals}
          required
        />

        <SelectField
          name="riskTolerance"
          label="Risk tolerance"
          placeholder="Select your risk level"
          options={RISK_TOLERANCE_OPTIONS}
          control={control}
          error={errors.riskTolerance}
          required
        />

        <SelectField
          name="preferredIndustry"
          label="Preferred industry"
          placeholder="Select your preferred industry"
          options={PREFERRED_INDUSTRIES}
          control={control}
          error={errors.preferredIndustry}
          required
        />

        <Button
          type="submit"
          disabled={isSubmitting || !isDirty}
          className="h-10 bg-yellow-500 px-5 text-sm font-bold text-ink hover:bg-yellow-400"
        >
          {isSubmitting ? "Saving…" : "Save changes"}
        </Button>
      </form>
    </Section>
  );
};

const PreferencesTab = ({ profile }: { profile: UserProfile }) => {
  // Optimistic: the switch is the whole control, so waiting for a round trip
  // before it moves makes it feel broken. Reverted if the save fails.
  const [subscribed, setSubscribed] = useState(!profile.dailyDigestOptOut);
  const [pending, startTransition] = useTransition();
  const [traderProfilePublic, setTraderProfilePublic] = useState(profile.traderProfile?.isPublic ?? true);

  const toggle = (next: boolean) => {
    const previous = subscribed;
    setSubscribed(next);

    startTransition(async () => {
      const result = await updateEmailPreferences(!next);
      if (result.success) {
        toast.success(next ? "You'll receive the daily digest" : "Daily digest turned off");
      } else {
        setSubscribed(previous);
        toast.error(result.error ?? "Could not save your preference");
      }
    });
  };

  const toggleTraderProfile = (next: boolean) => {
    const previous = traderProfilePublic;
    setTraderProfilePublic(next);
    startTransition(async () => {
      const current = profile.traderProfile;
      const result = await updateTraderProfile({
        bio: current?.bio ?? '', insignia: current?.insignia ?? 'cyber-shield',
        theme: current?.theme ?? 'emerald', isPublic: next,
      });
      if (!result.success) {
        setTraderProfilePublic(previous);
        toast.error(result.error);
      } else {
        toast.success(next ? 'Trader profile is public' : 'Trader profile hidden and leaderboard identity anonymized');
      }
    });
  };

  return (
    <Section
      title="Email"
      description="Choose what lands in your inbox. Account and security email is always sent."
    >
      <div className="flex items-start justify-between gap-4 rounded-lg border border-hairline bg-surface-2 p-4">
        <div className="min-w-0">
          <Label htmlFor="daily-digest" className="text-sm font-medium text-gray-100">
            Daily market digest
          </Label>
          <p className="mt-1 text-sm text-gray-400">
            A Schema-written summary of the news around the symbols on your watchlist, sent
            each day.
          </p>
        </div>
        <Switch
          id="daily-digest"
          checked={subscribed}
          onCheckedChange={toggle}
          disabled={pending}
          aria-label="Daily market digest"
        />
      </div>
      <div className="mt-3 flex items-start justify-between gap-4 rounded-lg border border-hairline bg-surface-2 p-4">
        <div className="min-w-0">
          <Label htmlFor="public-trader-profile" className="text-sm font-medium text-gray-100">Public trader profile</Label>
          <p className="mt-1 text-sm text-gray-400">Share your name, simulated performance, current holdings, quantities, entry prices, and recent trade history. Open orders remain private.</p>
        </div>
        <Switch id="public-trader-profile" checked={traderProfilePublic} onCheckedChange={toggleTraderProfile} disabled={pending} aria-label="Public trader profile" />
      </div>
    </Section>
  );
};

const SecurityTab = () => {
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PasswordFormData>({
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    mode: "onBlur",
  });

  const onSubmit = async (data: PasswordFormData) => {
    const result = await changePassword({
      currentPassword: data.currentPassword,
      newPassword: data.newPassword,
    });

    if (result.success) {
      toast.success("Password changed", {
        description: "Any other devices signed in to this account have been signed out.",
      });
      reset();
    } else {
      toast.error(result.error ?? "Could not change your password");
    }
  };

  return (
    <Section
      title="Password"
      description="Changing your password signs out every other device on this account."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <InputField
          name="currentPassword"
          label="Current password"
          placeholder="Your current password"
          type="password"
          register={register}
          error={errors.currentPassword}
          validation={{ required: "Current password is required" }}
        />

        <InputField
          name="newPassword"
          label="New password"
          placeholder="At least 8 characters"
          type="password"
          register={register}
          error={errors.newPassword}
          validation={{
            required: "New password is required",
            minLength: { value: 8, message: "Must be at least 8 characters" },
          }}
        />

        <InputField
          name="confirmPassword"
          label="Confirm new password"
          placeholder="Repeat the new password"
          type="password"
          register={register}
          error={errors.confirmPassword}
          validation={{
            required: "Please confirm your new password",
            validate: (value: string) =>
              value === watch("newPassword") || "Passwords do not match",
          }}
        />

        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-10 bg-yellow-500 px-5 text-sm font-bold text-ink hover:bg-yellow-400"
        >
          {isSubmitting ? "Changing…" : "Change password"}
        </Button>
      </form>
    </Section>
  );
};

const DangerTab = () => {
  const router = useRouter();
  const [confirmation, setConfirmation] = useState("");
  const [pending, startTransition] = useTransition();

  const CONFIRM_WORD = "DELETE";
  const armed = confirmation.trim().toUpperCase() === CONFIRM_WORD;

  const onDelete = () => {
    if (!armed) return;

    startTransition(async () => {
      const result = await deleteAccount();
      if (result.success) {
        await signOut();
        router.push("/");
      } else {
        toast.error(result.error ?? "Could not delete your account");
      }
    });
  };

  return (
    <section className="rounded-xl border border-red-500/25 bg-surface-1 p-5 shadow-elev-1 sm:rounded-2xl sm:p-6">
      <h2 className="text-base font-semibold text-gray-100">Delete your account</h2>
      <p className="mt-1 text-sm text-gray-400">
        This permanently removes your account, your watchlist, your price alerts, and every
        record of your simulated trading — positions, orders, trade history and your equity
        curve. It cannot be undone.
      </p>

      <div className="mt-5 space-y-3">
        <Label htmlFor="delete-confirm" className="text-sm text-gray-400">
          Type <span className="font-mono font-semibold text-gray-100">{CONFIRM_WORD}</span> to
          confirm
        </Label>
        <input
          id="delete-confirm"
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
          autoComplete="off"
          placeholder={CONFIRM_WORD}
          className="block w-full max-w-xs rounded-lg border border-hairline bg-surface-2 px-3 py-2 text-sm text-gray-100 outline-none placeholder:text-gray-500 focus:border-hairline-strong"
        />
        <Button
          type="button"
          onClick={onDelete}
          disabled={!armed || pending}
          className="h-10 bg-red-600 px-5 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-40"
        >
          {pending ? "Deleting…" : "Delete my account"}
        </Button>
      </div>
    </section>
  );
};

export default SettingsView;
