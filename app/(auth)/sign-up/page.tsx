'use client';

import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import InputField from "@/components/forms/InputField";
import SelectField from "@/components/forms/SelectField";
import { INVESTMENT_GOALS, PREFERRED_INDUSTRIES, RISK_TOLERANCE_OPTIONS } from "@/lib/constants";
import { CountrySelectField } from "@/components/forms/CountrySelectField";
import FooterLink from "@/components/forms/FooterLink";
import { signUpWithEmail } from "@/lib/actions/auth.actions";
import { toast } from "sonner";
import Turnstile, { type TurnstileHandle } from "@/components/forms/Turnstile";
import { useCallback, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getSafeInternalRedirect } from "@/lib/config/visitor-gate";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";
import { rememberVerificationEmail } from "@/lib/better-auth/verification-draft";

const DEFAULT_VALUES: SignUpFormData = {
    fullName: '',
    email: '',
    password: '',
    country: 'MM',
    investmentGoals: 'Growth',
    riskTolerance: 'Medium',
    preferredIndustry: 'Technology',
};

const SignUpPage = () => {
    const router = useRouter();
    const searchParams = useSearchParams();
    const redirectParam = searchParams?.get('redirect');
    const safeRedirect = getSafeInternalRedirect(redirectParam, '/dashboard');
    const oauthErrorURL = redirectParam
        ? `/sign-up?redirect=${encodeURIComponent(safeRedirect)}`
        : '/sign-up';

    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const [signupSubmitted, setSignupSubmitted] = useState(false);
    const turnstileRef = useRef<TurnstileHandle>(null);
    const handleCaptchaToken = useCallback((token: string | null) => setCaptchaToken(token), []);
    const {
        register,
        handleSubmit,
        control,
        formState: { errors, isSubmitting },
    } = useForm<SignUpFormData>({
        defaultValues: DEFAULT_VALUES,
        mode: 'onBlur',
    });

    const createAccount = async (data: SignUpFormData) => {
        let created = false;
        try {
            const result = await signUpWithEmail({ ...data, captchaToken, redirect: safeRedirect });
            if (!result.success) {
                toast.error(result.error);
                return;
            }
            created = true;
            setSignupSubmitted(true);
            toast.success('Account created! Check your email to verify.');
            rememberVerificationEmail(data.email);
            router.push(redirectParam ? `/verify-email?redirect=${encodeURIComponent(safeRedirect)}` : '/verify-email');
        } catch (err) {
            toast.error('Sign up failed', {
                description: err instanceof Error ? err.message : 'Something went wrong — try again.',
            });
        } finally {
            // Turnstile tokens are single-use. A failed submission must always
            // receive a fresh token before the user can correct and retry.
            if (!created) turnstileRef.current?.reset();
        }
    };

    return (
        <>
            <h1 className="mb-2 text-2xl font-bold text-gray-100 sm:text-3xl">Create your account</h1>
            <p className="mb-6 text-sm text-gray-400 sm:mb-8 sm:text-base">Join WOWS and start tracking</p>

            <form onSubmit={handleSubmit(createAccount)} className="space-y-5">
                <InputField
                    name="fullName"
                    label="Full Name"
                    placeholder="your name"
                    register={register}
                    error={errors.fullName}
                    validation={{ required: 'Your name is required', minLength: 2 }}
                />

                <InputField
                    name="email"
                    label="Email"
                    placeholder="your@email.com"
                    register={register}
                    error={errors.email}
                    validation={{ required: 'A valid email is required', pattern: /^\S+@\S+\.\S+$/ }}
                />

                <InputField
                    name="password"
                    label="Password"
                    placeholder="At least 8 characters"
                    type="password"
                    register={register}
                    error={errors.password}
                    validation={{ required: 'Password is required', minLength: 8 }}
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
                    label="Investment Goals"
                    placeholder="Select your investment goal"
                    options={INVESTMENT_GOALS}
                    control={control}
                    error={errors.investmentGoals}
                    required
                />

                <SelectField
                    name="riskTolerance"
                    label="Risk Tolerance"
                    placeholder="Select your risk level"
                    options={RISK_TOLERANCE_OPTIONS}
                    control={control}
                    error={errors.riskTolerance}
                    required
                />

                <SelectField
                    name="preferredIndustry"
                    label="Preferred Industry"
                    placeholder="Select your preferred industry"
                    options={PREFERRED_INDUSTRIES}
                    control={control}
                    error={errors.preferredIndustry}
                    required
                />
                <Turnstile ref={turnstileRef} onTokenChange={handleCaptchaToken} />
                <Button type="submit" disabled={isSubmitting || signupSubmitted} className="auth-submit-btn mt-6 w-full">
                    {signupSubmitted ? 'Redirecting to verification…' : isSubmitting ? 'Creating account…' : 'Create account'}
                </Button>

                <GoogleSignInButton callbackURL={safeRedirect} errorCallbackURL={oauthErrorURL} />

                <FooterLink
                    text="Already have an account?"
                    linkText="Sign in"
                    href={redirectParam ? `/sign-in?redirect=${encodeURIComponent(safeRedirect)}` : "/sign-in"}
                />
            </form>
        </>
    );
};

export default SignUpPage;
