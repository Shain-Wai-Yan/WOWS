'use server';

import {getAuth} from "@/lib/better-auth/auth";
import {inngest} from "@/lib/inngest/client";
import {headers} from "next/headers";

export const signUpWithEmail = async ({ email, password, fullName, country, investmentGoals, riskTolerance, preferredIndustry, invitationCode }: SignUpFormData) => {
    if (invitationCode !== process.env.SHAIN_STUDIO_INVITATION_CODE) {
        return { success: false, error: 'Invalid invitation code. Please check the code and try again.' };
    }

    try {
        const auth = await getAuth();
        // The profile fields are persisted on the user document via the
        // `additionalFields` declared in `lib/better-auth/auth.ts`. They used
        // to travel only on the Inngest event below, which meant the sign-up
        // form collected four answers and stored none of them.
        const response = await auth.api.signUpEmail({
            body: {
                email,
                password,
                name: fullName,
                country,
                investmentGoals,
                riskTolerance,
                preferredIndustry,
            },
        })

        if(response) {
            await inngest.send({
                name: 'app/user.created',
                data: { email, name: fullName, country, investmentGoals, riskTolerance, preferredIndustry }
            })
        }

        return { success: true, data: response }
    } catch (e) {
        console.log('Sign up failed', e)
        return { success: false, error: 'An error occurred during sign up. Please try again.' }
    }
}

export const signInWithEmail = async ({ email, password }: SignInFormData) => {
    try {
        const auth = await getAuth();
        const response = await auth.api.signInEmail({ body: { email, password } })

        return { success: true, data: response }
    } catch (e) {
        console.log('Sign in failed', e)
        return { success: false, error: 'Invalid credentials. Please check your email and password.' }
    }
}

export const signOut = async () => {
    try {
        const auth = await getAuth();
        await auth.api.signOut({ headers: await headers() });
    } catch (e) {
        console.log('Sign out failed', e)
        return { success: false, error: 'Sign out failed' }
    }
}
