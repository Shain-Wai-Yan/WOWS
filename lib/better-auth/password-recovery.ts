export const RESET_PASSWORD_TOKEN_TTL_SECONDS = 60 * 60;
export const RESET_PASSWORD_MIN_LENGTH = 8;
export const RESET_PASSWORD_MAX_LENGTH = 128;
export const RESET_REQUEST_RATE_LIMIT = { window: 15 * 60, max: 3 } as const;
export const RESET_SUBMISSION_RATE_LIMIT = { window: 15 * 60, max: 10 } as const;

export function normalizeRecoveryEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return /^\S+@\S+\.\S+$/.test(email) ? email : null;
}

export function validateResetPassword(value: unknown): string | null {
  if (typeof value !== 'string') return 'Enter a new password.';
  if (value.length < RESET_PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${RESET_PASSWORD_MIN_LENGTH} characters.`;
  }
  if (value.length > RESET_PASSWORD_MAX_LENGTH) {
    return `Password must be at most ${RESET_PASSWORD_MAX_LENGTH} characters.`;
  }
  return null;
}
