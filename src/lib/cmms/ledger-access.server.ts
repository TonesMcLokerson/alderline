import { assertSameOrigin, currentUser, type SessionUser } from "@/lib/cmms/auth.server";

export type { SessionUser };

/**
 * Every shared-ledger read and write calls this first.
 * The session cookie is checked on the server. Hiding a screen is not enough.
 * Sign-in, when extended, stays behind this function.
 */
export async function assertLedgerAccess(): Promise<SessionUser> {
  assertSameOrigin();
  const user = await currentUser();
  if (!user) {
    const { AuthError } = await import("@/lib/cmms/auth.server");
    throw new AuthError("Sign in required.", 401);
  }
  return user;
}
