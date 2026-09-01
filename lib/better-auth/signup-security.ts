/**
 * Production signup is deliberately fail-closed. A public account-creation
 * endpoint is a cost and abuse boundary, so it must not quietly become open if
 * a deployment is missing its Turnstile or email credentials.
 */
export type SignupSecurityConfig = {
  isProduction: boolean;
  turnstileSecretKey: string | null;
  isReady: boolean;
};

type SignupSecurityEnvironment = Partial<Pick<
  NodeJS.ProcessEnv,
  | 'NODE_ENV'
  | 'TURNSTILE_SECRET_KEY'
  | 'NEXT_PUBLIC_TURNSTILE_SITE_KEY'
  | 'RESEND_API_KEY'
  | 'RESEND_EMAIL_API_KEY'
  | 'RESEND_E_MAIL_API_KEY'
>>;

const required = (value: string | undefined) => value?.trim() || null;

export function getSignupSecurityConfig(
  environment: SignupSecurityEnvironment = process.env,
): SignupSecurityConfig {
  const isProduction = environment.NODE_ENV === 'production';
  const turnstileSecretKey = required(environment.TURNSTILE_SECRET_KEY);
  const hasEmailAccount = Boolean(
    required(environment.RESEND_EMAIL_API_KEY)
    || required(environment.RESEND_E_MAIL_API_KEY)
    || required(environment.RESEND_API_KEY),
  );

  return {
    isProduction,
    turnstileSecretKey,
    isReady: !isProduction || Boolean(
      turnstileSecretKey
      && required(environment.NEXT_PUBLIC_TURNSTILE_SITE_KEY)
      && hasEmailAccount,
    ),
  };
}
