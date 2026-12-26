import "server-only";

import { Prisma, type Account } from "../../../generated/prisma/client";

import { ITSELF } from "~/lib/audit-text";
import { isRole, type Role } from "~/lib/roles";
import { audit } from "~/server/audit";
import { db } from "~/server/db";

/** What an identity provider, proxy or JWT says about someone. */
export type Identity = {
  issuer: string;
  id: string;
  username: string;
  email: string | null;
  name: string | null;
  picture: string | null;
  /** undefined: roles do not come from there. null: none of them is usable. */
  role?: Role | null;
  /** The same for groups. null: the provider did not name any. */
  groups?: string[] | null;
};

type Options = {
  /** false: only those who already have an account get in. */
  create: boolean;
  /** For new accounts and everyone the provider names no role for. */
  role: Role;
  how: string;
};

const subjectOf = ({ issuer, id }: Identity) => `${issuer} ${id}`;
const issuerOf = (subject: string) => subject.split(" ")[0]!;

export const findAccount = async (identity: Identity) =>
  (await db.account.findUnique({
    where: { subject: subjectOf(identity) },
  })) ?? byEmail(identity);

/** Finds the account for an identity, refreshes it or creates it. */
export async function accountFor(
  identity: Identity,
  { create, role, how }: Options,
): Promise<Account | null> {
  const subject = subjectOf(identity);
  const known = await findAccount(identity);
  if (known) return refresh(known, identity, role);
  if (!create) return null;
  try {
    const account = await db.account.create({
      data: {
        username: await freeUsername(identity.username),
        email: await freeEmail(identity.email),
        displayName: identity.name,
        picture: identity.picture,
        role: identity.role ?? role,
        groups: groupsOf(identity, null),
        subject,
        automatic: true,
      },
    });
    await audit(account.username, "account.join", account.username, how);
    return account;
  } catch (error) {
    // The browser sends several requests at once; one of them was faster.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return db.account.findUnique({ where: { subject } });
    throw error;
  }
}

/**
 * By email address only if the account does not already belong to someone else
 * at the same provider: otherwise anyone who enters another person's address
 * there would get in.
 */
async function byEmail({ email, issuer }: Identity) {
  if (!email) return null;
  const account = await db.account.findUnique({ where: { email } });
  return account && (!account.subject || issuerOf(account.subject) !== issuer)
    ? account
    : null;
}

async function refresh(
  account: Account,
  identity: Identity,
  fallback: Role,
): Promise<Account> {
  const subject = subjectOf(identity);
  const role =
    identity.role === undefined || account.role === "owner"
      ? account.role
      : (identity.role ??
        // Whoever loses the role at the provider should not keep it here.
        (account.automatic ? fallback : account.role));
  const email =
    identity.email && identity.email !== account.email
      ? ((await freeEmail(identity.email)) ?? account.email)
      : account.email;
  const next = {
    subject,
    role,
    email,
    displayName: identity.name ?? account.displayName,
    picture: identity.picture ?? account.picture,
    groups: groupsOf(identity, account.groups),
  };
  const changed = Object.entries(next).some(
    ([key, value]) => account[key as keyof Account] !== value,
  );
  return changed
    ? db.account.update({ where: { id: account.id }, data: next })
    : account;
}

/**
 * What to remember about someone's groups. Some providers leave them out when
 * there are none, so silence only counts if there were some before.
 */
const groupsOf = ({ groups }: Identity, known: string | null) =>
  groups
    ? JSON.stringify([...new Set(groups)].sort())
    : groups === null && known !== null
      ? "[]"
      : known;

const freeEmail = async (email: string | null) =>
  email && !(await db.account.findUnique({ where: { email } })) ? email : null;

async function freeUsername(wanted: string): Promise<string> {
  const base = wanted.trim().slice(0, 36) || "user";
  for (let n = 1; ; n++) {
    const username = n === 1 ? base : `${base}-${n}`;
    if (
      username !== ITSELF &&
      !(await db.account.findUnique({ where: { username } }))
    )
      return username;
  }
}

export const roleOf = (account: { role: string }): Role =>
  isRole(account.role) ? account.role : "member";
