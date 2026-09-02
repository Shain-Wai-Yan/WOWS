const PRODUCTION_SITE_URL = 'https://wows.shainwaiyan.com';

type AuthBaseUrlEnvironment = Partial<Pick<
  NodeJS.ProcessEnv,
  | 'NODE_ENV'
  | 'BETTER_AUTH_URL'
  | 'NEXT_PUBLIC_SITE_URL'
  | 'NEXT_PUBLIC_BASE_URL'
  | 'VERCEL_PROJECT_PRODUCTION_URL'
  | 'VERCEL_URL'
>>;

function validOrigin(value: string | undefined, production: boolean): string | null {
  const candidate = value?.trim();
  if (!candidate) return null;

  try {
    const withProtocol = candidate.includes('://') ? candidate : `https://${candidate}`;
    const url = new URL(withProtocol);
    if (!url.hostname || url.username || url.password || url.search || url.hash) return null;
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && !production)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Resolve the public origin Better Auth uses in verification and OAuth URLs.
 *
 * A malformed deployment value must never be passed through: Better Auth
 * concatenates its verification path to this value, which previously produced
 * `http:///verify-email` links when the configured URL had no hostname.
 */
export function resolveAuthBaseURL(
  environment: AuthBaseUrlEnvironment = process.env,
): string {
  const production = environment.NODE_ENV === 'production';
  const candidates = [
    environment.BETTER_AUTH_URL,
    environment.NEXT_PUBLIC_SITE_URL,
    environment.NEXT_PUBLIC_BASE_URL,
    environment.VERCEL_PROJECT_PRODUCTION_URL,
    environment.VERCEL_URL,
  ];

  for (const candidate of candidates) {
    const origin = validOrigin(candidate, production);
    if (origin) return origin;
  }

  return production ? PRODUCTION_SITE_URL : 'http://localhost:3000';
}
