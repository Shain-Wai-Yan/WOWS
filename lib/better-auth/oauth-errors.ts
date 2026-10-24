const ACCOUNT_NOT_LINKED_MESSAGE =
  'This email already has a WOWS account that is not verified. Sign in with your password and verify your email before trying Google again.';

const GENERIC_OAUTH_MESSAGE =
  'Could not sign in with Google. Please try again or use your email and password.';

export function getOAuthErrorMessage(errorCode: string | null | undefined): string {
  const normalized = errorCode?.trim().toLowerCase();

  switch (normalized) {
    case 'account_not_linked':
      return ACCOUNT_NOT_LINKED_MESSAGE;
    case 'access_denied':
    case 'consent_required':
      return 'Google sign-in was cancelled. You can try again whenever you are ready.';
    case 'state_mismatch':
    case 'invalid_state':
      return 'Your Google sign-in session expired. Please try again.';
    case 'oauth_provider_not_found':
    case 'provider_not_found':
      return 'Google sign-in is temporarily unavailable. Please use your email and password.';
    case 'account_already_linked_to_different_user':
    case 'unable_to_link_account':
      return 'This Google account cannot be connected here. Sign in another way or contact support.';
    default:
      return GENERIC_OAUTH_MESSAGE;
  }
}
