export type GoogleOAuthConfig = {
  clientId: string;
  clientSecret: string;
};

type GoogleOAuthEnvironment = {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  [key: string]: string | undefined;
};

/**
 * Google OAuth is additive: missing credentials leave email/password auth
 * available, while a partial configuration is treated as disabled rather
 * than sending a malformed OAuth request to Google.
 */
export function getGoogleOAuthConfig(
  environment: GoogleOAuthEnvironment = process.env,
): GoogleOAuthConfig | null {
  const clientId = environment.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = environment.GOOGLE_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}
