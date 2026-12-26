const MESSAGES: Record<string, string> = {
  account_not_linked:
    "There is already an account with this email. Sign in with your password, then connect Google in your settings.",
  access_denied: "Google sign-in was cancelled.",
  "email_doesn't_match":
    "That Google account has a different email. Use the one that matches your account.",
  account_already_linked_to_different_user: "That Google account belongs to another user here.",
};

/** Explains the `error` that the auth library adds to the address when Google sign-in fails. */
export function googleError(code: unknown): string | undefined {
  if (typeof code !== "string" || !code) return undefined;
  return MESSAGES[code] ?? "Google sign-in did not work. Try again.";
}
