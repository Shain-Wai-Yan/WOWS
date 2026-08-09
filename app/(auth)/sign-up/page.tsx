'use client';

import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import InputField from "@/components/forms/InputField";
import SelectField from "@/components/forms/SelectField";
import { INVESTMENT_GOALS, PREFERRED_INDUSTRIES, RISK_TOLERANCE_OPTIONS } from "@/lib/constants";
import { CountrySelectField } from "@/components/forms/CountrySelectField";
import FooterLink from "@/components/forms/FooterLink";
import { signUpWithEmail } from "@/lib/actions/auth.actions";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

const DEFAULT_VALUES: SignUpFormData = {
    fullName: '',
    email: '',
    password: '',
    country: 'US',
    investmentGoals: 'Growth',
    riskTolerance: 'Medium',
    preferredIndustry: 'Technology',
    invitationCode: '',
};

const SignUpPage = () => {
    const router = useRouter();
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
        try {
            const result = await signUpWithEmail(data);
            if (!result.success) {
                toast.error(result.error);
                return;
            }
            router.push('/');
        } catch (err) {
            toast.error('Sign up failed', {
                description: err instanceof Error ? err.message : 'Something went wrong — try again.',
            });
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
                    placeholder="Shain Wai Yan"
                    register={register}
                    error={errors.fullName}
                    validation={{ required: 'Your name is required', minLength: 2 }}
                />

                <InputField
                    name="email"
                    label="Email"
                    placeholder="contact@shainwaiyan.com"
                    register={register}
                    error={errors.email}
                    validation={{ required: 'A valid email is required', pattern: /^\w+@\w+\.\w+$/ }}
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

                <InputField
                    name="invitationCode"
                    label="Shain Studio Invitation Code"
                    placeholder="Enter your invitation code"
                    register={register}
                    error={errors.invitationCode}
                    validation={{ required: 'Invitation code is required' }}
                />

                <Button type="submit" disabled={isSubmitting} className="auth-submit-btn mt-6 w-full">
                    {isSubmitting ? 'Creating account…' : 'Create account'}
                </Button>

                <FooterLink text="Already have an account?" linkText="Sign in" href="/sign-in" />
            </form>
        </>
    );
};

export default SignUpPage;
