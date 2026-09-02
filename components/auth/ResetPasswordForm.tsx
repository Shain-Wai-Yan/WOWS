"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import InputField from "@/components/forms/InputField";
import { completePasswordReset } from "@/lib/actions/auth.actions";
import { RESET_PASSWORD_MIN_LENGTH } from "@/lib/better-auth/password-recovery";

type ResetPasswordValues = { password: string; confirmPassword: string };

export default function ResetPasswordForm({ token, invalidLink }: { token: string | null; invalidLink: boolean }) {
  const [completed, setCompleted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({ defaultValues: { password: "", confirmPassword: "" }, mode: "onBlur" });
  const password = watch("password");

  useEffect(() => {
    if (token) window.history.replaceState(window.history.state, document.title, "/reset-password");
  }, [token]);

  const submit = async ({ password: newPassword }: ResetPasswordValues) => {
    if (!token) return;
    setSubmitError(null);
    const result = await completePasswordReset({ token, newPassword });
    if (!result.success) {
      setSubmitError(result.error);
      return;
    }
    setCompleted(true);
  };

  if (completed) {
    return (
      <>
        <h1 className="mb-2 text-2xl font-bold text-gray-100 sm:text-3xl">Password updated</h1>
        <p className="mb-6 text-sm leading-relaxed text-gray-400 sm:mb-8 sm:text-base">
          Your password has been reset and every signed-in device has been signed out.
        </p>
        <Button asChild className="auth-submit-btn w-full">
          <Link href="/sign-in">Sign in with your new password</Link>
        </Button>
      </>
    );
  }

  if (!token || invalidLink) {
    return (
      <>
        <h1 className="mb-2 text-2xl font-bold text-gray-100 sm:text-3xl">Link unavailable</h1>
        <p className="mb-6 text-sm leading-relaxed text-gray-400 sm:mb-8 sm:text-base">
          This password reset link is invalid, expired, or has already been used. Request a new one to continue.
        </p>
        <Button asChild className="auth-submit-btn w-full">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <h1 className="mb-2 text-2xl font-bold text-gray-100 sm:text-3xl">Choose a new password</h1>
      <p className="mb-6 text-sm leading-relaxed text-gray-400 sm:mb-8 sm:text-base">
        Use at least {RESET_PASSWORD_MIN_LENGTH} characters. This will sign out every device using your account.
      </p>

      <form onSubmit={handleSubmit(submit)} className="space-y-5">
        <InputField
          name="password"
          label="New password"
          placeholder="At least 8 characters"
          type="password"
          register={register}
          error={errors.password}
          validation={{ required: "New password is required", minLength: { value: RESET_PASSWORD_MIN_LENGTH, message: `Must be at least ${RESET_PASSWORD_MIN_LENGTH} characters` }, maxLength: { value: 128, message: "Must be at most 128 characters" } }}
        />
        <InputField
          name="confirmPassword"
          label="Confirm new password"
          placeholder="Repeat your new password"
          type="password"
          register={register}
          error={errors.confirmPassword}
          validation={{ required: "Please confirm your new password", validate: (value: string) => value === password || "Passwords do not match" }}
        />
        {submitError && <p role="alert" className="text-sm text-red-500">{submitError}</p>}
        <Button type="submit" disabled={isSubmitting} className="auth-submit-btn mt-6 w-full">
          {isSubmitting ? "Updating password…" : "Update password"}
        </Button>
      </form>
    </>
  );
}
