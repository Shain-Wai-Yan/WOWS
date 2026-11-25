const key = "wows:verification-email";
const lifetimeMs = 30 * 60_000;

export function rememberVerificationEmail(email: string) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ email, expiresAt: Date.now() + lifetimeMs }));
  } catch {
    // The user can enter the email on the verification screen.
  }
}

export function readVerificationEmail(): string {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (typeof draft?.email === "string" && draft.expiresAt > Date.now()) return draft.email;
    sessionStorage.removeItem(key);
  } catch {
    // Ignore corrupt or unavailable storage.
  }
  return "";
}
