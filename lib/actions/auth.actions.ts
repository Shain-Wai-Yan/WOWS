'use server';

import { getAuth } from "../../lib/better-auth/auth.ts";
import { headers } from "next/headers";
import { getSignupSecurityConfig } from "../better-auth/signup-security.ts";

type ActionResult<T> = { success: true; data: T } | { success: false; error: string };

async function attempt<T>(label: string, fallbackMessage: string, run: () => Promise<T>): Promise<ActionResult<T>> {
    try {
        return { success: true, data: await run() };
    } catch (e) {
        console.error(`${label} failed`, e);
        return { success: false, error: fallbackMessage };
    }
}

type PublicSignUpData = SignUpFormData & { captchaToken?: string | null };

export const signUpWithEmail = async ({ email, password, fullName, country, investmentGoals, riskTolerance, preferredIndustry, captchaToken }: PublicSignUpData) => {
    const signupSecurity = getSignupSecurityConfig();
    if (!signupSecurity.isReady) {
        return { success: false, error: 'Sign up is temporarily unavailable. Please try again later.' } as const;
    }
    if (signupSecurity.isProduction && !captchaToken) {
        return { success: false, error: 'Please complete the security check and try again.' } as const;
    }

    return attempt('Sign up', 'An error occurred during sign up. Please try again.', async () => {
        const auth = await getAuth();
        // The profile fields are persisted on the user document via the
        // `additionalFields` declared in `lib/better-auth/auth.ts`. They used
        // to travel only on the Inngest event below, which meant the sign-up
        // form collected four answers and stored none of them.
        const response = await auth.api.signUpEmail({
            body: { email, password, name: fullName, country, investmentGoals, riskTolerance, preferredIndustry },
            headers: captchaToken ? { 'x-captcha-response': captchaToken } : undefined,
        });

        return response;
    });
};

export const signInWithEmail = async ({ email, password }: SignInFormData) =>
    attempt('Sign in', 'Could not sign in. If you just created an account, verify your email and try again.', async () => {
        const auth = await getAuth();
        return auth.api.signInEmail({ body: { email, password } });
    });

export const signOut = async () => {
    const result = await attempt('Sign out', 'Sign out failed', async () => {
        const auth = await getAuth();
        await auth.api.signOut({ headers: await headers() });
    });
    return result.success ? undefined : result;
};
