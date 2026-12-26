import "server-only";

import { TRPCError } from "@trpc/server";

import type { HsNode, HsUser } from "~/lib/headscale-types";
import { roleCan } from "~/lib/roles";
import { db } from "~/server/db";
import { getI18n } from "~/i18n/server";
import { headscale } from "~/server/headscale";
import type { Viewer } from "./session";

type Link = {
  personId: string | null;
  personCreated: Date | null;
  subject: string | null;
  email: string | null;
};

/** The two APIs write the same time with different precision. */
const second = (time: Date | string) =>
  Math.floor(new Date(time).getTime() / 1000);

const clean = (id: string) => id.replace(/([^:])\/{2,}/g, "$1/");

/** The linked person, if they still exist. */
export const linkedPerson = (
  account: Pick<Link, "personId" | "personCreated">,
  users: HsUser[],
) =>
  users.find(
    (u) =>
      u.id === account.personId &&
      account.personCreated !== null &&
      second(u.created) === second(account.personCreated),
  ) ?? null;

/**
 * Whoever signs in to Headscale and here through the same provider is the same
 * person. Otherwise the email address counts, if it is unique.
 */
export function matchPerson(
  { subject, email }: Pick<Link, "subject" | "email">,
  users: HsUser[],
): HsUser | null {
  const id = subject && clean(subject.replace(" ", "/"));
  const same = id && users.find((u) => clean(u.providerId) === id);
  if (same) return same;
  const matches = email
    ? users.filter((u) => u.email.toLowerCase() === email)
    : [];
  return matches.length === 1 ? matches[0]! : null;
}

/** Finds the matching person for an account without one and remembers them. */
export async function linkPerson(accountId: string): Promise<HsUser | null> {
  const account = await db.account.findUniqueOrThrow({
    where: { id: accountId },
  });
  if (!account.personId && !account.subject && !account.email) return null;
  const users = await (await headscale()).users();
  const linked = linkedPerson(account, users);
  if (linked) return linked;
  const match = matchPerson(account, users);
  const taken =
    match && (await db.account.findUnique({ where: { personId: match.id } }));
  const person = match && !taken ? match : null;
  if (person ?? account.personId)
    await db.account
      .update({
        where: { id: accountId },
        data: {
          personId: person?.id ?? null,
          personCreated: person && new Date(person.created),
        },
      })
      // Two requests at once: the other one has already entered them.
      .catch(() => undefined);
  return person;
}

/** To be thrown when the role does not allow something. */
export const forbidden = async () =>
  new TRPCError({
    code: "FORBIDDEN",
    message: (await getI18n()).t("errors.notAllowed"),
  });

/** The own person, or an error if the account has none. */
export async function requirePerson(viewer: Viewer): Promise<HsUser> {
  const person = await linkPerson(viewer.id);
  if (!person) throw await forbidden();
  return person;
}

const isOwn = (node: HsNode, person: HsUser) =>
  node.owner?.id === person.id && node.tags.length === 0;

/** Anyone may manage their own devices, others only with the permission. */
export async function requireNode(viewer: Viewer, id: string) {
  if (roleCan(viewer.role, "devices")) return;
  const person = await requirePerson(viewer);
  const node = (await (await headscale()).nodes()).find((n) => n.id === id);
  if (!node || !isOwn(node, person)) throw await forbidden();
}

export const ownNodes = (nodes: HsNode[], person: HsUser | null) =>
  person ? nodes.filter((n) => isOwn(n, person)) : [];
