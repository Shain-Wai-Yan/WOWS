'use client';

import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import InputField from '@/components/forms/InputField';
import FooterLink from '@/components/forms/FooterLink';
import { signInWithEmail } from '@/lib/actions/auth.actions';
import { toast } from 'sonner';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { getSafeInternalRedirect } from '@/lib/config/visitor-gate';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import { rememberVerificationEmail } from '@/lib/better-auth/verification-draft';

const SignInPage = () => {
    const router = useRouter();
    const searchParams = useSearchParams();
    const redirectParam = searchParams?.get('redirect');
    const safeRedirect = getSafeInternalRedirect(redirectParam, '/dashboard');
    const oauthErrorURL = redirectParam
        ? `/sign-in?redirect=${encodeURIComponent(safeRedirect)}`
        : '/sign-in';

    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting },
    } = useForm<SignInFormData>({
        defaultValues: {
            email: '',
            password: '',
        },
        mode: 'onBlur',
    });

    const authenticate = async (data: SignInFormData) => {
        try {
            const result = await signInWithEmail(data);
            if (!result.success) {
                if (result.error.toLowerCase().includes('verify your email')) {
                    toast.error(result.error, {
                        duration: 10000,
                        action: {
                            label: 'Verify email',
                            onClick: () => {
                                rememberVerificationEmail(data.email);
                                router.push(redirectParam ? `/verify-email?redirect=${encodeURIComponent(safeRedirect)}` : '/verify-email');
                            },
                        },
                    });
                    return;
                }
                toast.error(result.error);
                return;
            }
            // Start a fresh document request so the root Server Component sees
            // the Set-Cookie response from sign-in instead of reusing a
            // prefetched signed-out router entry.
            window.location.replace(safeRedirect);
        } catch (err) {
            toast.error('Sign in failed', {
                description: err instanceof Error ? err.message : 'Something went wrong — try again.',
            });
        }
    };

    return (
        <>
            <h1 className="mb-2 text-2xl font-bold text-gray-100 sm:text-3xl">Welcome back</h1>
            <p className="mb-6 text-sm text-gray-400 sm:mb-8 sm:text-base">Track stocks like a pro</p>

            <form onSubmit={handleSubmit(authenticate)} className="space-y-5">
                <InputField
                    name="email"
                    label="Email"
                    placeholder="you@example.com"
                    register={register}
                    error={errors.email}
                    validation={{ required: 'Email is required', pattern: /^\S+@\S+\.\S+$/ }}
                />

                <div className="-mt-2 text-right">
                    <Link href="/forgot-password" className="auth-footer-note text-sm">
                        Forgot password?
                    </Link>
                </div>

                <InputField
                    name="password"
                    label="Password"
                    placeholder="Enter your password"
                    type="password"
                    register={register}
                    error={errors.password}
                    validation={{ required: 'Password is required', minLength: 8 }}
                />

                <Button type="submit" disabled={isSubmitting} className="auth-submit-btn mt-6 w-full">
                    {isSubmitting ? 'Signing in…' : 'Sign in'}
                </Button>

                <GoogleSignInButton callbackURL={safeRedirect} errorCallbackURL={oauthErrorURL} />

                <FooterLink
                    text="Don't have an account?"
                    linkText="Create an account"
                    href={redirectParam ? `/sign-up?redirect=${encodeURIComponent(safeRedirect)}` : "/sign-up"}
                />
            </form>
        </>
    );
};

export default SignInPage;
