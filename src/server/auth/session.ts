import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";

import type { Account } from "../../../generated/prisma/client";
import { env } from "~/env";
import { basePath } from "~/lib/base-path";
import type { Role } from "~/lib/roles";
import { db } from "~/server/db";
import { pictures } from "~/server/pictures";
import { decrypt, encrypt } from "~/server/secrets";
import { externalIdentity, externalKind, type ExternalKind } from "./external";
import { accountFor, roleOf } from "./identity";

const COOKIE = "hsui_session";
const LIFETIME = 14 * 24 * 60 * 60_000;
const HOUR = 60 * 60_000;

const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** The address from the environment, if it is set there. */
export function fixedAppUrl(): string | null {
  const url = env.APP_URL?.replace(/\/+$/, "");
  if (!url) return null;
  return url.endsWith(basePath) ? url : url + basePath;
}

/** Public address of the interface, including the base path. */
export async function appUrl(): Promise<string> {
  const fixed = fixedAppUrl();
  if (fixed) return fixed;
  const h = await headers();
  // If there is no proxy in front, Next sets the header itself.
  const proto = h.get("x-forwarded-proto")?.split(",")[0] ?? "http";
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  return `${proto}://${host}${basePath}`;
}

const cookiePath = basePath || "/";

export async function createSession(accountId: string, idToken?: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + LIFETIME);
  await db.$transaction([
    db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    db.session.create({
      data: {
        id: digest(token),
        accountId,
        expiresAt,
        idToken: idToken && encrypt(idToken),
      },
    }),
    db.account.update({
      where: { id: accountId },
      data: { lastLoginAt: new Date() },
    }),
  ]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: (await appUrl()).startsWith("https://"),
    path: cookiePath,
    expires: expiresAt,
  });
}

export type Viewer = {
  id: string;
  username: string;
  /** Full name, if known. */
  name: string;
  email: string | null;
  picture: string | null;
  role: Role;
  hasPassword: boolean;
  /** Who signed the person in. "session": here, with a password or SSO. */
  via: "session" | ExternalKind;
  /** false: the sign-in comes from outside and cannot be ended here. */
  canSignOut: boolean;
};

const viewerOf = async (
  account: Account,
  via: Viewer["via"],
): Promise<Viewer> => ({
  id: account.id,
  username: account.username,
  name: account.displayName ?? account.username,
  email: account.email,
  picture: (await pictures())(account.picture, account.email),
  role: roleOf(account),
  hasPassword: account.passwordHash !== null,
  via,
  canSignOut: via === "session" || env.AUTH_LOGOUT_URL !== undefined,
});

/** Who is currently signed in. Looked up only once per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  const session = token
    ? await db.session.findUnique({
        where: { id: digest(token) },
        include: { account: true },
      })
    : null;
  // Whoever explicitly signed in here takes precedence. This way the owner
  // gets in even if the proxy knows them under a different name.
  if (session && session.expiresAt >= new Date())
    return viewerOf(session.account, "session");
  return fromOutside();
});

async function fromOutside(): Promise<Viewer | null> {
  const kind = externalKind();
  if (!kind || !(await isSetUp())) return null;
  const identity = await externalIdentity(await headers());
  if (!identity) return null;
  const account = await accountFor(identity, {
    create: true,
    role: env.AUTH_DEFAULT_ROLE,
    how: kind,
  });
  if (!account) return null;
  if (Date.now() - (account.lastLoginAt?.getTime() ?? 0) > HOUR)
    await db.account.update({
      where: { id: account.id },
      data: { lastLoginAt: new Date() },
    });
  return viewerOf(account, kind);
}

/** Ends the session and returns what it had started with. */
export async function endSession(): Promise<{ idToken: string | null }> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  jar.delete({ name: COOKIE, path: cookiePath });
  if (!token) return { idToken: null };
  const where = { id: digest(token) };
  const session = await db.session.findUnique({ where });
  await db.session.deleteMany({ where });
  return { idToken: session?.idToken ? decrypt(session.idToken) : null };
}

export async function endOtherSessions(accountId: string) {
  const token = (await cookies()).get(COOKIE)?.value;
  await db.session.deleteMany({
    where: { accountId, ...(token ? { id: { not: digest(token) } } : {}) },
  });
}

export const isSetUp = async () =>
  (await db.account.count({ where: { role: "owner" } })) > 0;
