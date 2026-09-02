"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import InputField from "@/components/forms/InputField";
import { requestPasswordReset } from "@/lib/actions/auth.actions";

type ForgotPasswordValues = { email: string };

export default function ForgotPasswordForm() {
  const [submitted, setSubmitted] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({ defaultValues: { email: "" }, mode: "onBlur" });

  const submit = async ({ email }: ForgotPasswordValues) => {
    setRequestError(null);
    const result = await requestPasswordReset(email);
    if (!result.success) {
      setRequestError(result.error);
      return;
    }
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <>
        <h1 className="mb-2 text-2xl font-bold text-gray-100 sm:text-3xl">Check your inbox</h1>
        <p className="mb-6 text-sm leading-relaxed text-gray-400 sm:mb-8 sm:text-base">
          If an account exists for that email, we&apos;ve sent a password reset link. It expires in one hour.
        </p>
        <Button asChild className="auth-submit-btn w-full">
          <Link href="/sign-in">Back to sign in</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <h1 className="mb-2 text-2xl font-bold text-gray-100 sm:text-3xl">Reset your password</h1>
      <p className="mb-6 text-sm leading-relaxed text-gray-400 sm:mb-8 sm:text-base">
        Enter your account email and we&apos;ll send a one-time reset link.
      </p>

      <form onSubmit={handleSubmit(submit)} className="space-y-5">
        <InputField
          name="email"
          label="Email"
          placeholder="you@example.com"
          register={register}
          error={errors.email}
          validation={{ required: "Email is required", pattern: { value: /^\S+@\S+\.\S+$/, message: "Enter a valid email" } }}
        />
        {requestError && <p role="alert" className="text-sm text-red-500">{requestError}</p>}
        <Button type="submit" disabled={isSubmitting} className="auth-submit-btn mt-6 w-full">
          {isSubmitting ? "Sending link…" : "Send reset link"}
        </Button>
        <p className="pt-4 text-center text-sm text-gray-500">
          Remember your password? <Link href="/sign-in" className="auth-footer-note">Sign in</Link>
        </p>
      </form>
    </>
  );
}
