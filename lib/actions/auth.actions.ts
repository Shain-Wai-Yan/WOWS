'use server';

import { getAuth } from "../../lib/better-auth/auth.ts";
import { headers } from "next/headers";
import { inngest } from "../../lib/inngest/client.ts";

type ActionResult<T> = { success: true; data: T } | { success: false; error: string };

async function attempt<T>(label: string, fallbackMessage: string, run: () => Promise<T>): Promise<ActionResult<T>> {
    try {
        return { success: true, data: await run() };
    } catch (e) {
        console.error(`${label} failed`, e);
        return { success: false, error: fallbackMessage };
    }
}

export const signUpWithEmail = async ({ email, password, fullName, country, investmentGoals, riskTolerance, preferredIndustry, invitationCode }: SignUpFormData) => {
    if (invitationCode !== process.env.SHAIN_STUDIO_INVITATION_CODE) {
        return { success: false, error: 'Invalid invitation code. Please check the code and try again.' } as const;
    }

    return attempt('Sign up', 'An error occurred during sign up. Please try again.', async () => {
        const auth = await getAuth();
        // The profile fields are persisted on the user document via the
        // `additionalFields` declared in `lib/better-auth/auth.ts`. They used
        // to travel only on the Inngest event below, which meant the sign-up
        // form collected four answers and stored none of them.
        const response = await auth.api.signUpEmail({
            body: { email, password, name: fullName, country, investmentGoals, riskTolerance, preferredIndustry },
        });

        if (response) {
            // Inngest durably accepts the event and owns retries. The signup
            // remains successful if the scheduler is temporarily unavailable,
            // but the failure is visible instead of silently dropping mail.
            try {
                await inngest.send({
                    name: 'app/user.created',
                    data: { email, name: fullName, country, investmentGoals, riskTolerance, preferredIndustry },
                });
            } catch (error) {
                console.error('[signup-email] could not enqueue welcome email', error);
            }
        }

        return response;
    });
};

export const signInWithEmail = async ({ email, password }: SignInFormData) =>
    attempt('Sign in', 'Invalid credentials. Please check your email and password.', async () => {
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
