import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { deleteCookie, getRequest, setCookie } from "@tanstack/react-start/server";
import { getSql } from "@/lib/db";
import { isLockedOut, isRole, type Role } from "@/lib/cmms/permissions";

function scryptKey(
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number },
) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, keylen, options, (err, key) => {
      if (err) reject(err);
      else resolve(key as Buffer);
    });
  });
}
const SESSION_COOKIE = "alderline_session";
const SESSION_DAYS = 14;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEYLEN = 32;

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

type UserRow = {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: string;
  disabled: boolean;
};

export class AuthError extends Error {
  readonly status: 401 | 403;
  constructor(message: string, status: 401 | 403) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

function sessionPepper(): string {
  const fromEnv = process.env.ALDERLINE_SESSION_SECRET?.trim();
  if (fromEnv) {
    if (fromEnv.length < 16) {
      throw new Error("ALDERLINE_SESSION_SECRET must be at least 16 characters.");
    }
    return fromEnv;
  }
  if (process.env.VERCEL) {
    throw new Error(
      "Set ALDERLINE_SESSION_SECRET on Vercel (a long random string). Sessions cannot be signed without it.",
    );
  }
  return "local-dev-session-pepper-not-for-production";
}

let dummyHash: Promise<string> | null = null;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scryptKey(password, salt, KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4] ?? "", "base64");
  const expected = Buffer.from(parts[5] ?? "", "base64");
  if (!n || !r || !p || salt.length === 0 || expected.length === 0) return false;
  const key = await scryptKey(password, salt, expected.length, { N: n, r, p });
  if (key.length !== expected.length) return false;
  return timingSafeEqual(key, expected);
}

function tokenHash(token: string) {
  return createHash("sha256").update(`${sessionPepper()}:${token}`).digest("hex");
}

function cookieOptions(maxAge: number) {
  const request = getRequest();
  const proto = request?.headers.get("x-forwarded-proto") ?? "http";
  const secure = proto === "https" || Boolean(process.env.VERCEL);
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export function assertSameOrigin() {
  const request = getRequest();
  if (!request) throw new AuthError("Sign in required.", 401);
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return;
  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AuthError("Blocked.", 403);
  }
  if (originHost !== host) throw new AuthError("Blocked.", 403);
}

function clientAddress() {
  const request = getRequest();
  const forwarded = request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "local";
}

async function userCount() {
  const sql = await getSql();
  const rows = await sql<{ n: number | string }>`select count(*)::int as n from cmms_user`;
  return Number(rows[0]?.n ?? 0);
}

export async function bootstrapAdminFromEnv() {
  const email = process.env.ALDERLINE_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ALDERLINE_ADMIN_PASSWORD ?? "";
  const name = process.env.ALDERLINE_ADMIN_NAME?.trim() || "Plant admin";
  if (!email || password.length < 10) return;
  if ((await userCount()) > 0) return;
  await createUser({ name, email, password, role: "admin" });
}

export async function needsSetup() {
  await bootstrapAdminFromEnv();
  return (await userCount()) === 0;
}

export async function currentUser(): Promise<SessionUser | null> {
  const token = readSessionCookie();
  if (!token) return null;
  const sql = await getSql();
  const rows = await sql<UserRow>`
    select u.id, u.name, u.email, u.password_hash, u.role, u.disabled
    from cmms_session s
    join cmms_user u on u.id = s.user_id
    where s.token_hash = ${tokenHash(token)}
      and s.expires_at > now()
      and u.disabled = false
  `;
  const row = rows[0];
  if (!row || !isRole(row.role)) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

function readSessionCookie() {
  const request = getRequest();
  if (!request) return null;
  const header = request.headers.get("cookie") ?? "";
  const match = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return null;
  const value = match.slice(SESSION_COOKIE.length + 1);
  return value ? decodeURIComponent(value) : null;
}

async function recentFailures(email: string) {
  const sql = await getSql();
  const rows = await sql<{ n: number | string }>`
    select count(*)::int as n from cmms_login_attempt
    where email = ${email} and at > now() - interval '15 minutes'
  `;
  return Number(rows[0]?.n ?? 0);
}

export async function signIn(emailRaw: string, password: string): Promise<SessionUser> {
  assertSameOrigin();
  const email = emailRaw.trim().toLowerCase();
  if (!email || !password) throw new AuthError("Email or password is wrong.", 401);
  if (isLockedOut(await recentFailures(email))) {
    throw new AuthError("Too many sign-in attempts. Try again in a few minutes.", 401);
  }
  const sql = await getSql();
  const rows = await sql<UserRow>`
    select id, name, email, password_hash, role, disabled from cmms_user where email = ${email}
  `;
  const row = rows[0];
  dummyHash ??= hashPassword("not-a-real-password");
  const ok = await verifyPassword(password, row?.password_hash ?? (await dummyHash));
  if (!row || !ok || row.disabled || !isRole(row.role)) {
    await sql`insert into cmms_login_attempt (email) values (${email})`;
    throw new AuthError("Email or password is wrong.", 401);
  }
  await sql`delete from cmms_login_attempt where email = ${email}`;
  const token = randomBytes(32).toString("base64url");
  const id = `s-${randomBytes(8).toString("hex")}`;
  await sql`
    insert into cmms_session (id, user_id, token_hash, expires_at)
    values (${id}, ${row.id}, ${tokenHash(token)}, now() + interval '14 days')
  `;
  setCookie(SESSION_COOKIE, token, cookieOptions(60 * 60 * 24 * SESSION_DAYS));
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

export async function signOut() {
  assertSameOrigin();
  const token = readSessionCookie();
  if (token) {
    const sql = await getSql();
    await sql`delete from cmms_session where token_hash = ${tokenHash(token)}`;
  }
  deleteCookie(SESSION_COOKIE, cookieOptions(0));
}

export async function createUser(input: {
  name: string;
  email: string;
  password: string;
  role: Role;
}) {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (name.length < 2) throw new AuthError("Give the person a name.", 403);
  if (!email.includes("@")) throw new AuthError("Enter an email address.", 403);
  if (input.password.length < 10)
    throw new AuthError("Password must be at least 10 characters.", 403);
  const sql = await getSql();
  const password_hash = await hashPassword(input.password);
  const id = `u-${randomBytes(8).toString("hex")}`;
  try {
    await sql`
      insert into cmms_user (id, name, email, password_hash, role)
      values (${id}, ${name}, ${email}, ${password_hash}, ${input.role})
    `;
  } catch {
    throw new AuthError("That email is already in use.", 403);
  }
  return { id, name, email, role: input.role };
}

export async function setupFirstAdmin(input: { name: string; email: string; password: string }) {
  assertSameOrigin();
  if (!(await needsSetup())) throw new AuthError("An admin already exists.", 403);
  await createUser({ ...input, role: "admin" });
  return signIn(input.email, input.password);
}

export function generatePassword() {
  return randomBytes(9).toString("base64url");
}

export async function listUsers() {
  const sql = await getSql();
  const rows = await sql<{
    id: string;
    name: string;
    email: string;
    role: string;
    disabled: boolean;
  }>`
    select id, name, email, role, disabled from cmms_user order by name
  `;
  return rows.filter(
    (row): row is { id: string; name: string; email: string; role: Role; disabled: boolean } =>
      isRole(row.role),
  );
}

export async function setUserPassword(userId: string, password: string) {
  if (password.length < 10) throw new AuthError("Password must be at least 10 characters.", 403);
  const sql = await getSql();
  const password_hash = await hashPassword(password);
  const updated =
    await sql`update cmms_user set password_hash = ${password_hash} where id = ${userId} returning id`;
  if (!updated[0]) throw new AuthError("That person is not on the list.", 403);
  await sql`delete from cmms_session where user_id = ${userId}`;
}

export async function setUserRole(actorId: string, userId: string, role: Role) {
  if (actorId === userId && role !== "admin") {
    throw new AuthError("You can't remove your own admin role.", 403);
  }
  const sql = await getSql();
  if (role !== "admin") {
    const admins = await sql<{ n: number | string }>`
      select count(*)::int as n from cmms_user where role = 'admin' and disabled = false and id <> ${userId}
    `;
    const target = await sql<{ role: string }>`select role from cmms_user where id = ${userId}`;
    if (target[0]?.role === "admin" && Number(admins[0]?.n ?? 0) === 0) {
      throw new AuthError("Keep at least one admin.", 403);
    }
  }
  const updated = await sql`update cmms_user set role = ${role} where id = ${userId} returning id`;
  if (!updated[0]) throw new AuthError("That person is not on the list.", 403);
}

export async function setUserDisabled(actorId: string, userId: string, disabled: boolean) {
  if (actorId === userId && disabled)
    throw new AuthError("You can't disable your own sign-in.", 403);
  const sql = await getSql();
  if (disabled) {
    const target = await sql<{ role: string }>`select role from cmms_user where id = ${userId}`;
    if (target[0]?.role === "admin") {
      const admins = await sql<{ n: number | string }>`
        select count(*)::int as n from cmms_user where role = 'admin' and disabled = false and id <> ${userId}
      `;
      if (Number(admins[0]?.n ?? 0) === 0) throw new AuthError("Keep at least one admin.", 403);
    }
  }
  await sql`update cmms_user set disabled = ${disabled} where id = ${userId}`;
  if (disabled) await sql`delete from cmms_session where user_id = ${userId}`;
}

export function clientAddressForLog() {
  return clientAddress();
}
