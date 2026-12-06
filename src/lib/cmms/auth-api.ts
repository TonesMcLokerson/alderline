import { createServerFn } from "@tanstack/react-start";
import type { Role } from "@/lib/cmms/permissions";
import type { SessionUser } from "@/lib/cmms/auth.server";

async function auth() {
  return import("@/lib/cmms/auth.server");
}

async function requireAdmin() {
  const { assertLedgerAccess } = await import("@/lib/cmms/ledger-access.server");
  const actor = await assertLedgerAccess();
  if (actor.role !== "admin") {
    const { AuthError } = await auth();
    throw new AuthError("You can't manage users.", 403);
  }
  return actor;
}

export const fetchAuthState = createServerFn({ method: "POST" }).handler(async () => {
  const { currentUser, needsSetup } = await auth();
  const setup = await needsSetup();
  const user = setup ? null : await currentUser();
  return { user, needsSetup: setup };
});

export const signInOnServer = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string }) => input)
  .handler(async ({ data }) => {
    const { signIn } = await auth();
    const user = await signIn(data.email, data.password);
    return { user };
  });

export const signOutOnServer = createServerFn({ method: "POST" }).handler(async () => {
  const { signOut } = await auth();
  await signOut();
  return { ok: true };
});

export const setupAdminOnServer = createServerFn({ method: "POST" })
  .validator((input: { name: string; email: string; password: string }) => input)
  .handler(async ({ data }) => {
    const { setupFirstAdmin } = await auth();
    const user = await setupFirstAdmin(data);
    return { user };
  });

export const listUsersOnServer = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  const { listUsers } = await auth();
  return listUsers();
});

export const createUserOnServer = createServerFn({ method: "POST" })
  .validator((input: { name: string; email: string; password: string; role: Role }) => input)
  .handler(async ({ data }) => {
    await requireAdmin();
    const { createUser } = await auth();
    return createUser(data);
  });

export const resetPasswordOnServer = createServerFn({ method: "POST" })
  .validator((input: { userId: string; password: string }) => input)
  .handler(async ({ data }) => {
    await requireAdmin();
    const { setUserPassword } = await auth();
    await setUserPassword(data.userId, data.password);
    return { ok: true };
  });

export const setRoleOnServer = createServerFn({ method: "POST" })
  .validator((input: { userId: string; role: Role }) => input)
  .handler(async ({ data }) => {
    const actor = await requireAdmin();
    const { setUserRole } = await auth();
    await setUserRole(actor.id, data.userId, data.role);
    return { ok: true };
  });

export const setDisabledOnServer = createServerFn({ method: "POST" })
  .validator((input: { userId: string; disabled: boolean }) => input)
  .handler(async ({ data }) => {
    const actor = await requireAdmin();
    const { setUserDisabled } = await auth();
    await setUserDisabled(actor.id, data.userId, data.disabled);
    return { ok: true };
  });

export const generatePasswordOnServer = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  const { generatePassword } = await auth();
  return { password: generatePassword() };
});

export type { SessionUser };
