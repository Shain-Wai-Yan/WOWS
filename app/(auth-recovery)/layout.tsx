import AuthShell from "@/components/auth/AuthShell";

/**
 * Recovery must remain reachable even with an old session cookie: a reset is
 * often the action that invalidates that session after suspected compromise.
 */
export default function AuthRecoveryLayout({ children }: { children: React.ReactNode }) {
  return <AuthShell>{children}</AuthShell>;
}
