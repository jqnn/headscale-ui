import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";

import { env } from "~/env";
import { db } from "~/server/db";

const COOKIE = "hsui_session";
const LIFETIME = 14 * 24 * 60 * 60_000;

const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** Öffentliche Adresse, unter der die Oberfläche gerade aufgerufen wird. */
export async function appUrl(): Promise<string> {
  if (env.APP_URL) return env.APP_URL.replace(/\/+$/, "");
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0] ?? "http";
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  return `${proto}://${host}`;
}

export async function createSession(accountId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + LIFETIME);
  await db.$transaction([
    db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    db.session.create({ data: { id: digest(token), accountId, expiresAt } }),
    db.account.update({
      where: { id: accountId },
      data: { lastLoginAt: new Date() },
    }),
  ]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: (await appUrl()).startsWith("https://"),
    path: "/",
    expires: expiresAt,
  });
}

export type Viewer = {
  id: string;
  username: string;
  email: string | null;
  role: "admin" | "viewer";
  hasPassword: boolean;
};

/** Wer gerade angemeldet ist. Je Anfrage nur einmal nachgeschlagen. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { id: digest(token) },
    include: { account: true },
  });
  if (!session || session.expiresAt < new Date()) return null;
  const { id, username, email, role, passwordHash } = session.account;
  return {
    id,
    username,
    email,
    role: role === "admin" ? "admin" : "viewer",
    hasPassword: passwordHash !== null,
  };
});

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: digest(token) } });
  jar.delete(COOKIE);
}

export async function endOtherSessions(accountId: string) {
  const token = (await cookies()).get(COOKIE)?.value;
  await db.session.deleteMany({
    where: { accountId, ...(token ? { id: { not: digest(token) } } : {}) },
  });
}

export const isSetUp = async () =>
  (await db.account.count({ where: { role: "admin" } })) > 0;
