import "server-only";

import { TRPCError } from "@trpc/server";
import { createHash, randomBytes } from "node:crypto";
import { setTimeout } from "node:timers/promises";

import type { Invite, InviteUse } from "../../generated/prisma/client";
import { getI18n } from "~/i18n/server";
import type { HsUser } from "~/lib/headscale-types";
import type { News } from "~/lib/news";
import { personName } from "~/lib/nodes";
import { sharedOneByOne } from "~/lib/one-by-one";
import { audit } from "~/server/audit";
import { linkedPerson } from "~/server/auth/person";
import { db } from "~/server/db";
import { headscale, type HeadscaleClient } from "~/server/headscale";
import { decrypt, encrypt } from "~/server/secrets";

type WithUses = Invite & { uses: InviteUse[] };

const HOUR = 60 * 60_000;
const uses = { uses: { orderBy: { createdAt: "asc" } } } as const;

/**
 * Two devices at the same time must not both get the last place, and tidying
 * up in the background must not settle the same invitation as a request.
 */
const turn = sharedOneByOne("invites");

const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** Returns what has to be in the link. Nobody can look it up afterwards. */
export async function createInvite(input: {
  person: HsUser;
  devices: number;
  expiresAt: Date;
  actor: string;
}): Promise<string> {
  // Links in messages often lose a dash or a dot at the end.
  const token = randomBytes(16).toString("hex");
  const { person, ...rest } = input;
  await db.invite.create({
    data: {
      ...rest,
      tokenHash: digest(token),
      personId: person.id,
      personCreated: new Date(person.created),
      personName: personName(person),
    },
  });
  return token;
}

/** null: the link never worked, or no longer does. */
async function findInvite(token: string) {
  const invite = await db.invite.findUnique({
    where: { tokenHash: digest(token) },
    include: uses,
  });
  if (!invite || invite.expiresAt <= new Date()) return null;
  const client = await headscale();
  const person = linkedPerson(invite, await client.users());
  return person && { invite, person, client };
}

async function requireInvite(token: string) {
  const found = await findInvite(token);
  if (found) return found;
  throw new TRPCError({
    code: "NOT_FOUND",
    message: (await getI18n()).t("join.invalid"),
  });
}

/**
 * Headscale does not say which device came with a key. With several new ones at
 * once, any name would be a guess.
 */
async function whoCame(
  client: HeadscaleClient,
  personId: string,
  since: Date,
): Promise<string | null> {
  const look = async () =>
    (await client.nodes()).filter(
      (n) =>
        n.owner?.id === personId &&
        n.tags.length === 0 &&
        new Date(n.created) >= since,
    );
  let found = await look();
  if (!found.length) {
    // The key counts as used a moment before the device is in the list.
    await setTimeout(1000);
    found = await look();
  }
  return found.length === 1 ? found[0]!.name : null;
}

const tell = (invite: Invite, device: string | null) =>
  audit(invite.personName, "invite.join", device ?? undefined, invite.actor);

/** Finds out which of the join keys have been used by now. */
async function settle(
  invite: WithUses,
  client: HeadscaleClient,
): Promise<InviteUse[]> {
  if (invite.uses.every((use) => use.joinedAt)) return invite.uses;
  const keys = new Map((await client.authKeys()).map((k) => [k.id, k]));
  const left: InviteUse[] = [];
  for (const use of invite.uses)
    if (use.joinedAt) left.push(use);
    else if (use.keyId && keys.get(use.keyId)?.used) {
      const device = await whoCame(client, invite.personId, use.createdAt);
      left.push(
        await db.inviteUse.update({
          where: { id: use.id },
          data: { slot: use.id, secret: null, joinedAt: new Date(), device },
        }),
      );
      await tell(invite, device);
    } else if (use.expiresAt > new Date()) left.push(use);
    else await db.inviteUse.delete({ where: { id: use.id } });
  return left;
}

const free = (invite: WithUses) =>
  invite.devices - invite.uses.filter((use) => use.joinedAt).length;

/** What the person behind the link needs to know. */
export const openInvite = (token: string) =>
  turn(async () => {
    const found = await findInvite(token);
    if (!found) return null;
    const { invite, person, client } = found;
    return {
      name: personName(person),
      devices: invite.devices,
      left: free({ ...invite, uses: await settle(invite, client) }),
    };
  });

async function requirePlace(invite: WithUses) {
  if (free(invite) > 0) return;
  throw new TRPCError({
    code: "FORBIDDEN",
    message: (await getI18n()).t("join.fullText", { n: invite.devices }),
  });
}

async function withdraw(use: InviteUse, client: HeadscaleClient) {
  if (use.keyId) await client.revokeAuthKey(use.keyId);
  await db.inviteUse.delete({ where: { id: use.id } });
}

/**
 * Makes room for one more device among the keys nobody has used yet, oldest
 * first. A key handed out earlier must not let in a device beyond the limit.
 */
async function makeRoom(
  invite: WithUses,
  client: HeadscaleClient,
): Promise<void> {
  const waiting = invite.uses.filter((use) => !use.joinedAt);
  const tooMany = waiting.length + 1 - free(invite);
  for (const use of waiting.slice(0, Math.max(0, tooMany)))
    await withdraw(use, client);
}

/** A key for one device. The same browser gets the same one while it is valid. */
export const joinKey = (token: string, slot: string) =>
  turn(async () => {
    const { invite, person, client } = await requireInvite(token);
    const now = await settle(invite, client);
    const mine = now.find((use) => use.slot === slot && use.secret);
    if (mine) return { id: mine.id, key: decrypt(mine.secret!) };
    await requirePlace({ ...invite, uses: now });

    // Whoever goes on with another device must not have to wait until the key
    // that nobody uses any more has expired.
    await makeRoom({ ...invite, uses: now }, client);

    const expiresAt = new Date(
      Math.min(Date.now() + HOUR, invite.expiresAt.getTime()),
    );
    const { id: keyId, key } = await client.createAuthKey({
      userId: person.id,
      reusable: false,
      ephemeral: false,
      expiry: expiresAt.toISOString(),
      // Whoever sent the invitation has already agreed to the device.
      preapproved: true,
    });
    const { id } = await db.inviteUse.create({
      data: {
        inviteId: invite.id,
        slot,
        keyId,
        secret: encrypt(key),
        expiresAt,
      },
    });
    return { id, key };
  });

/** gone: replaced, because someone went on with another device. */
export const joinProgress = (token: string, id: string) =>
  turn(async () => {
    const { invite, client } = await requireInvite(token);
    const use = (await settle(invite, client)).find((use) => use.id === id);
    return {
      state: !use
        ? ("gone" as const)
        : use.joinedAt
          ? ("joined" as const)
          : ("waiting" as const),
      device: use?.device ?? null,
    };
  });

/** For phones: their app signs in first and is then assigned to the person. */
export const joinWaiting = (token: string, authId: string) =>
  turn(async () => {
    const { invite, person, client } = await requireInvite(token);
    const now = { ...invite, uses: await settle(invite, client) };
    await requirePlace(now);
    const device = await client.registerNode(authId, person, true);
    // Only now: if the phone could not sign in, the keys stay as they were.
    await makeRoom(now, client);
    await db.inviteUse.create({
      data: {
        inviteId: invite.id,
        slot: randomBytes(16).toString("hex"),
        expiresAt: invite.expiresAt,
        joinedAt: new Date(),
        device,
      },
    });
    await tell(invite, device);
    return { device };
  });

export async function listInvites() {
  const invites = await db.invite.findMany({
    where: { expiresAt: { gt: new Date() } },
    include: uses,
    orderBy: { createdAt: "desc" },
  });
  return invites.map(({ id, personName, devices, actor, expiresAt, uses }) => {
    const done = uses.filter((use) => use.joinedAt);
    return {
      id,
      personName,
      devices,
      actor,
      expiresAt,
      joined: done.length,
      names: done.flatMap((use) => use.device ?? []),
    };
  });
}

/** The keys go first: as long as one is valid, the link is not dead yet. */
export const revokeInvite = (id: string) =>
  turn(async () => {
    const invite = await db.invite.findUnique({
      where: { id },
      include: uses,
    });
    if (!invite) return null;
    const waiting = invite.uses.filter((use) => !use.joinedAt);
    if (waiting.length) {
      const client = await headscale();
      for (const use of waiting) await withdraw(use, client);
    }
    await db.invite.delete({ where: { id } });
    return invite;
  });

/** Notices devices that came after the page was closed, and clears up. */
export async function tidyInvites(): Promise<News[]> {
  const waiting = { uses: { some: { joinedAt: null } } };
  const open = await db.invite.findMany({
    where: waiting,
    select: { id: true },
  });
  for (const { id } of open)
    await turn(async () => {
      const invite = await db.invite.findUnique({
        where: { id },
        include: uses,
      });
      if (invite) await settle(invite, await headscale());
    });
  await db.invite.deleteMany({
    where: { expiresAt: { lte: new Date() }, NOT: waiting },
  });
  return [];
}
