import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { MessageKey } from "~/i18n";
import { getI18n } from "~/i18n/server";
import type { HsAuthKey, HsUserRef } from "~/lib/headscale-types";
import { tidyAddress } from "~/lib/address";
import { isCidr } from "~/lib/ip";
import { roleCan } from "~/lib/roles";
import { authIdFrom } from "~/lib/join";
import { distinguish, personName } from "~/lib/nodes";
import { NODE_NAME, USER_NAME } from "~/lib/validate";
import { addressRanges, changeAddress } from "~/server/address";
import {
  adminProcedure,
  createTRPCRouter,
  procedureFor,
  protectedProcedure,
} from "~/server/api/trpc";
import { audit } from "~/server/audit";
import {
  forbidden,
  linkPerson,
  ownNodes,
  requireNode,
  requirePerson,
} from "~/server/auth/person";
import type { Viewer } from "~/server/auth/session";
import { forgetBlocked, rememberBlocked, withBlocked } from "~/server/blocked";
import {
  forgetConnection,
  headscale,
  HeadscaleError,
  type HeadscaleClient,
} from "~/server/headscale";
import { pictures } from "~/server/pictures";
import { getConnection, setSetting } from "~/server/settings";
import { env } from "~/env";
import { isOurs } from "~/lib/api-key";

const id = z.string().regex(/^\d+$/);
const target = z.object({ id, name: z.string() });

const nodeName = z
  .string()
  .trim()
  .toLowerCase()
  .regex(NODE_NAME, "errors.nodeName" satisfies MessageKey);
const tag = z
  .string()
  .regex(/^tag:[a-zA-Z][a-zA-Z0-9-]*$/, "errors.tag" satisfies MessageKey);
const isoDate = z.string().datetime();
const userName = z
  .string()
  .trim()
  .min(1, "errors.nameMissing" satisfies MessageKey)
  .regex(USER_NAME, "errors.userName" satisfies MessageKey);

const devices = procedureFor("devices");
const routes = procedureFor("routes");
const people = procedureFor("people");

/** Without the permission for everyone, it only works for the own person. */
async function requireSelf(viewer: Viewer, userId?: string) {
  if ((await requirePerson(viewer)).id !== userId) throw await forbidden();
}

async function findNode(client: HeadscaleClient, id: string) {
  const node = (await client.nodes()).find((n) => n.id === id);
  if (node) return node;
  throw new TRPCError({
    code: "NOT_FOUND",
    message: (await getI18n()).t("devices.gone"),
  });
}

export const nodesRouter = createTRPCRouter({
  /** Members only see their own devices. */
  list: protectedProcedure.query(async ({ ctx }) => {
    const client = await headscale({ shared: true });
    const nodes = await withBlocked(await client.nodes());
    if (!roleCan(ctx.viewer.role, "read"))
      return ownNodes(nodes, await linkPerson(ctx.viewer.id));
    const owners = new Map(
      nodes.flatMap((n) => (n.owner ? [[n.owner.id, n.owner]] : [])),
    );
    // The second request is only worthwhile for people with the same name.
    if (new Set([...owners.values()].map(personName)).size === owners.size)
      return nodes;
    const users = new Map(
      distinguish(await client.users()).map((u) => [u.id, u]),
    );
    return nodes.map((n) => {
      const user = n.owner && users.get(n.owner.id);
      return user
        ? { ...n, owner: { ...n.owner!, displayName: user.displayName } }
        : n;
    });
  }),

  rename: protectedProcedure
    .input(z.object({ node: target, name: nodeName }))
    .mutation(async ({ input, ctx }) => {
      await requireNode(ctx.viewer, input.node.id);
      await (await headscale()).renameNode(input.node.id, input.name);
      await audit(
        ctx.viewer.username,
        "node.rename",
        input.node.name,
        input.name,
      );
    }),

  setTags: routes
    .input(z.object({ node: target, tags: z.array(tag) }))
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).setTags(input.node.id, input.tags);
      await audit(
        ctx.viewer.username,
        "node.tags",
        input.node.name,
        input.tags.join(", "),
      );
    }),

  setRoutes: routes
    .input(
      z.object({
        node: target,
        routes: z.array(
          z.string().refine(isCidr, "errors.cidr" satisfies MessageKey),
        ),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).setRoutes(input.node.id, input.routes);
      await audit(
        ctx.viewer.username,
        "node.routes",
        input.node.name,
        input.routes.join(", ") || "none",
      );
    }),

  setExpiry: protectedProcedure
    .input(
      z.object({
        node: target,
        expiry: z.union([isoDate, z.literal("now")]).nullable(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      // Anyone may sign out their own. How long a device stays valid is decided
      // by whoever manages devices.
      if (input.expiry === "now") await requireNode(ctx.viewer, input.node.id);
      else if (!roleCan(ctx.viewer.role, "devices")) throw await forbidden();
      await (await headscale()).setExpiry(input.node.id, input.expiry);
      await audit(
        ctx.viewer.username,
        input.expiry === "now" ? "node.logout" : "node.expiry",
        input.node.name,
        input.expiry === "now" ? undefined : (input.expiry ?? "never"),
      );
    }),

  /** Where a new address can come from. null: it cannot be changed here. */
  addressRanges: adminProcedure.query(() => addressRanges()),

  setAddress: adminProcedure
    .input(
      z.object({
        id,
        changes: z
          .array(
            z.object({
              from: z.string(),
              to: z.string().transform(tidyAddress),
            }),
          )
          .min(1)
          .max(2),
      }),
    )
    .mutation(({ input, ctx }) =>
      changeAddress(input.id, input.changes, ctx.viewer.username),
    ),

  /** Lets in a device that is waiting or was locked out. */
  approve: devices
    .input(z.object({ node: target }))
    .mutation(async ({ input, ctx }) => {
      const client = await headscale();
      const node = await findNode(client, input.node.id);
      await client.setApproval(node.id, true);
      const back = await forgetBlocked(node.machineKey);
      await audit(
        ctx.viewer.username,
        back ? "node.unblock" : "node.approve",
        input.node.name,
      );
    }),

  /** Anyone may lock out their own, but only a manager lets it back in. */
  block: protectedProcedure
    .input(z.object({ node: target }))
    .mutation(async ({ input, ctx }) => {
      await requireNode(ctx.viewer, input.node.id);
      const client = await headscale();
      const node = await findNode(client, input.node.id);
      await client.setApproval(node.id, false);
      await rememberBlocked(node, ctx.viewer.username);
      await audit(ctx.viewer.username, "node.block", input.node.name);
    }),

  connection: protectedProcedure
    .input(z.object({ id }))
    .query(async ({ input, ctx }) => {
      if (!roleCan(ctx.viewer.role, "read"))
        await requireNode(ctx.viewer, input.id);
      return (await headscale({ shared: true })).connection(input.id);
    }),

  updateClient: devices
    .input(z.object({ node: target }))
    .mutation(async ({ input, ctx }) => {
      const started = await (await headscale()).updateNodeClient(input.node.id);
      if (started)
        await audit(ctx.viewer.username, "node.update", input.node.name);
      return { started };
    }),

  delete: protectedProcedure
    .input(z.object({ node: target }))
    .mutation(async ({ input, ctx }) => {
      await requireNode(ctx.viewer, input.node.id);
      const client = await headscale();
      const nodes = await client.nodes();
      const node = nodes.find((n) => n.id === input.node.id);
      await client.deleteNode(input.node.id);
      // Should it ever come back, it asks for approval like any other.
      if (
        node &&
        !nodes.some((n) => n !== node && n.machineKey === node.machineKey)
      )
        await forgetBlocked(node.machineKey);
      await audit(ctx.viewer.username, "node.delete", input.node.name);
    }),

  /** Registers a device that is waiting for confirmation. */
  register: protectedProcedure
    .input(z.object({ request: z.string().trim(), userId: id }))
    .mutation(async ({ input, ctx }) => {
      if (!roleCan(ctx.viewer.role, "devices"))
        await requireSelf(ctx.viewer, input.userId);
      const authId = authIdFrom(input.request);
      if (!authId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: ctx.i18n.t("errors.noAuthId"),
        });
      const client = await headscale();
      const user = (await client.users()).find((u) => u.id === input.userId);
      if (!user)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: ctx.i18n.t("errors.personGone"),
        });
      const name = await client.registerNode(
        authId,
        user,
        roleCan(ctx.viewer.role, "devices"),
      );
      await audit(ctx.viewer.username, "node.register", name, user.name);
      return { name };
    }),
});

const waitingSsh = procedureFor("devices", "policy").input(
  z.object({ request: z.string().trim() }),
);
/** The key from the link, and what to say if nobody is waiting for it. */
async function sshRequest(request: string) {
  const { t } = await getI18n();
  const authId = authIdFrom(request);
  if (!authId)
    throw new TRPCError({ code: "BAD_REQUEST", message: t("errors.noAuthId") });
  return {
    authId,
    gone: (error: unknown) => {
      if (error instanceof HeadscaleError && error.status === 404)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: t("errors.sshGone"),
        });
      throw error;
    },
  };
}

/** SSH sign-ins that someone has to confirm because a rule says so. */
export const sshRouter = createTRPCRouter({
  // The key is a secret, and the address of a query ends up in logs.
  request: waitingSsh.mutation(async ({ input }) => {
    const { authId, gone } = await sshRequest(input.request);
    return (await headscale()).sshRequest(authId).catch(gone);
  }),

  answer: waitingSsh
    .input(z.object({ allow: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      const { authId, gone } = await sshRequest(input.request);
      const client = await headscale();
      const asked = await client.sshRequest(authId).catch(gone);
      await client.answerSsh(authId, input.allow).catch(gone);
      await audit(
        ctx.viewer.username,
        input.allow ? "ssh.approve" : "ssh.reject",
        asked.source?.name,
        asked.destination?.name,
      );
    }),
});

export const usersRouter = createTRPCRouter({
  list: protectedProcedure.query(async ({ ctx }) => {
    if (!roleCan(ctx.viewer.role, "read")) {
      const person = await linkPerson(ctx.viewer.id);
      return person ? [person] : [];
    }
    const picture = await pictures();
    return distinguish(await (await headscale({ shared: true })).users()).map(
      (u) => ({
        ...u,
        avatar: picture(u.avatar, u.email),
      }),
    );
  }),

  /** The person that belongs to the own account. */
  own: protectedProcedure.query(({ ctx }) => linkPerson(ctx.viewer.id)),

  create: people
    .input(
      z.object({
        name: userName,
        displayName: z.string().trim().max(100).optional(),
        email: z
          .string()
          .trim()
          .email("errors.email" satisfies MessageKey)
          .optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).createUser(input);
      await audit(ctx.viewer.username, "user.create", input.name);
    }),

  rename: people
    .input(z.object({ user: target, name: userName }))
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).renameUser(input.user.id, input.name);
      await audit(
        ctx.viewer.username,
        "user.rename",
        input.user.name,
        input.name,
      );
    }),

  delete: people
    .input(z.object({ user: target }))
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).deleteUser(input.user.id);
      await ctx.db.account.updateMany({
        where: { personId: input.user.id },
        data: { personId: null, personCreated: null },
      });
      await ctx.db.invite.deleteMany({ where: { personId: input.user.id } });
      await audit(ctx.viewer.username, "user.delete", input.user.name);
    }),
});

const isOwnKey = (key: HsAuthKey, person: HsUserRef) =>
  key.user?.id === person.id && key.tags.length === 0;

export const keysRouter = createTRPCRouter({
  /** All join keys, or only those for the own person. */
  join: protectedProcedure.query(async ({ ctx }) => {
    const all =
      roleCan(ctx.viewer.role, "keys") || roleCan(ctx.viewer.role, "audit");
    const person = all ? null : await linkPerson(ctx.viewer.id);
    if (!all && !person) return [];
    const keys = await (await headscale()).authKeys();
    return all ? keys : keys.filter((k) => isOwnKey(k, person!));
  }),

  createJoin: protectedProcedure
    .input(
      z
        .object({
          userId: id.optional(),
          tags: z.array(tag).default([]),
          reusable: z.boolean(),
          ephemeral: z.boolean(),
          expiry: isoDate,
          description: z.string().trim().max(200).optional(),
        })
        .refine((v) => v.userId ?? v.tags.length, {
          message: "errors.personOrTag" satisfies MessageKey,
        }),
    )
    .mutation(async ({ input, ctx }) => {
      const { role } = ctx.viewer;
      if (!roleCan(role, "keys")) {
        if (input.tags.length) throw await forbidden();
        await requireSelf(ctx.viewer, input.userId);
      }
      const { key } = await (
        await headscale()
      ).createAuthKey({
        ...input,
        // Whoever may approve devices has already done so with the key.
        preapproved: roleCan(role, "devices"),
      });
      await audit(
        ctx.viewer.username,
        "key.create",
        "join",
        input.tags.join(", ") || undefined,
      );
      return { key };
    }),

  revokeJoin: protectedProcedure
    .input(z.object({ id }))
    .mutation(async ({ input, ctx }) => {
      const client = await headscale();
      if (!roleCan(ctx.viewer.role, "keys")) {
        const person = await requirePerson(ctx.viewer);
        const key = (await client.authKeys()).find((k) => k.id === input.id);
        if (!key || !isOwnKey(key, person)) throw await forbidden();
      }
      await client.revokeAuthKey(input.id);
      await audit(ctx.viewer.username, "key.revoke", "join", input.id);
    }),

  api: procedureFor("admin", "audit").query(async () => {
    const [keys, connection] = await Promise.all([
      headscale().then((c) => c.apiKeys()),
      getConnection(),
    ]);
    return keys.map((k) => ({
      ...k,
      ours: isOurs(k.prefix, connection?.apiKey),
    }));
  }),

  createApi: adminProcedure
    .input(z.object({ expiry: isoDate }))
    .mutation(async ({ input, ctx }) => {
      const key = await (await headscale()).createApiKey(input.expiry);
      await audit(ctx.viewer.username, "key.create", "api");
      return { key };
    }),

  revokeApi: adminProcedure
    .input(z.object({ id, prefix: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const connection = await getConnection();
      if (isOurs(input.prefix, connection?.apiKey))
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: ctx.i18n.t("errors.ownKey"),
        });
      await (await headscale()).revokeApiKey(input);
      await audit(ctx.viewer.username, "key.revoke", "api", input.prefix);
    }),

  /** Replaces the key with which the interface accesses Headscale. */
  renewOwn: adminProcedure.mutation(async ({ ctx }) => {
    if (env.HEADSCALE_API_KEY)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: ctx.i18n.t("errors.keyFromEnv"),
      });
    const client = await headscale();
    const connection = await getConnection();
    const old = (await client.apiKeys()).find((k) =>
      isOurs(k.prefix, connection?.apiKey),
    );
    const key = await client.createApiKey(
      new Date(Date.now() + 365 * 86_400_000).toISOString(),
    );
    await setSetting("headscale.apiKey", key);
    forgetConnection();
    await audit(ctx.viewer.username, "key.renew", "api");
    // The new key is already valid. If the old one is left over, that is no
    // reason to abort.
    const oldRevoked = !old
      ? false
      : await (await headscale()).revokeApiKey(old).then(
          () => true,
          () => false,
        );
    return { oldRevoked };
  }),

  oauth: procedureFor("admin", "audit").query(async () =>
    (await headscale()).oauthClients(),
  ),

  createOAuth: adminProcedure
    .input(
      z.object({
        description: z.string().trim().max(200),
        scopes: z
          .array(z.string())
          .min(1, "errors.scopes" satisfies MessageKey),
        tags: z.array(tag),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const created = await (await headscale()).createOAuthClient(input);
      await audit(
        ctx.viewer.username,
        "key.create",
        "oauth",
        input.description,
      );
      return created;
    }),

  deleteOAuth: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).deleteOAuthClient(input.id);
      await audit(ctx.viewer.username, "key.revoke", "oauth", input.id);
    }),
});
