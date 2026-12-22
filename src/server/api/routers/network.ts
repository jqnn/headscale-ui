import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { HsUser } from "~/lib/headscale-types";
import { isCidr } from "~/lib/ip";
import { authIdFrom } from "~/lib/join";
import { distinguish, personName } from "~/lib/nodes";
import {
  adminProcedure,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import { audit } from "~/server/audit";
import { forgetConnection, headscale } from "~/server/headscale";
import { getConnection, setSetting } from "~/server/settings";
import { env } from "~/env";
import { isOurs } from "~/lib/api-key";

const id = z.string().regex(/^\d+$/);
const target = z.object({ id, name: z.string() });

const nodeName = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/,
    "Erlaubt sind Kleinbuchstaben, Ziffern und Bindestriche.",
  );
const tag = z
  .string()
  .regex(
    /^tag:[a-zA-Z][a-zA-Z0-9-]*$/,
    "Tags bestehen aus Buchstaben, Ziffern und Bindestrichen.",
  );
const isoDate = z.string().datetime();
const userName = z
  .string()
  .trim()
  .min(1, "Gib einen Namen an.")
  .regex(
    /^[a-zA-Z][a-zA-Z0-9._@-]*$/,
    "Der Name beginnt mit einem Buchstaben und enthält nur Buchstaben, Ziffern, Punkt, Binde- und Unterstrich.",
  );

export const nodesRouter = createTRPCRouter({
  list: protectedProcedure.query(async () => {
    const client = await headscale();
    const nodes = await client.nodes();
    const owners = new Map(
      nodes.flatMap((n) => (n.owner ? [[n.owner.id, n.owner]] : [])),
    );
    // Nur bei gleichnamigen Personen lohnt die zweite Anfrage.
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

  rename: adminProcedure
    .input(z.object({ node: target, name: nodeName }))
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).renameNode(input.node.id, input.name);
      await audit(
        ctx.viewer.username,
        "node.rename",
        input.node.name,
        input.name,
      );
    }),

  setTags: adminProcedure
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

  setRoutes: adminProcedure
    .input(
      z.object({
        node: target,
        routes: z.array(
          z.string().refine(isCidr, "Das ist kein Adressbereich."),
        ),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).setRoutes(input.node.id, input.routes);
      await audit(
        ctx.viewer.username,
        "node.routes",
        input.node.name,
        input.routes.join(", ") || "keine",
      );
    }),

  setExpiry: adminProcedure
    .input(
      z.object({
        node: target,
        expiry: z.union([isoDate, z.literal("now")]).nullable(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).setExpiry(input.node.id, input.expiry);
      await audit(
        ctx.viewer.username,
        input.expiry === "now" ? "node.logout" : "node.expiry",
        input.node.name,
        input.expiry === "now" ? undefined : (input.expiry ?? "nie"),
      );
    }),

  approve: adminProcedure
    .input(z.object({ node: target }))
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).approveNode(input.node.id);
      await audit(ctx.viewer.username, "node.approve", input.node.name);
    }),

  updateClient: adminProcedure
    .input(z.object({ node: target }))
    .mutation(async ({ input, ctx }) => {
      const started = await (await headscale()).updateNodeClient(input.node.id);
      if (started)
        await audit(ctx.viewer.username, "node.update", input.node.name);
      return { started };
    }),

  delete: adminProcedure
    .input(z.object({ node: target }))
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).deleteNode(input.node.id);
      await audit(ctx.viewer.username, "node.delete", input.node.name);
    }),

  /** Trägt ein Gerät ein, das auf Bestätigung wartet. */
  register: adminProcedure
    .input(z.object({ request: z.string().trim(), userId: id }))
    .mutation(async ({ input, ctx }) => {
      const authId = authIdFrom(input.request);
      if (!authId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Darin steckt kein Schlüssel. Füge den Link oder Befehl ein, den das Gerät anzeigt.",
        });
      const client = await headscale();
      const user = await findUser(await client.users(), input.userId);
      const name = await client.registerNode(authId, user);
      await audit(ctx.viewer.username, "node.register", name, user.name);
      return { name };
    }),
});

async function findUser(users: HsUser[], userId: string) {
  const user = users.find((u) => u.id === userId);
  if (!user)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Diese Person gibt es nicht mehr.",
    });
  return user;
}

export const usersRouter = createTRPCRouter({
  list: protectedProcedure.query(async () =>
    distinguish(await (await headscale()).users()),
  ),

  create: adminProcedure
    .input(
      z.object({
        name: userName,
        displayName: z.string().trim().max(100).optional(),
        email: z
          .string()
          .trim()
          .email("Das ist keine E-Mail-Adresse.")
          .optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).createUser(input);
      await audit(ctx.viewer.username, "user.create", input.name);
    }),

  rename: adminProcedure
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

  delete: adminProcedure
    .input(z.object({ user: target }))
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).deleteUser(input.user.id);
      await audit(ctx.viewer.username, "user.delete", input.user.name);
    }),
});

export const keysRouter = createTRPCRouter({
  join: adminProcedure.query(async () => (await headscale()).authKeys()),

  createJoin: adminProcedure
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
          message: "Wähle eine Person oder mindestens einen Tag.",
        }),
    )
    .mutation(async ({ input, ctx }) => {
      const key = await (await headscale()).createAuthKey(input);
      await audit(
        ctx.viewer.username,
        "key.create",
        "Beitrittsschlüssel",
        input.tags.join(", ") || undefined,
      );
      return { key };
    }),

  revokeJoin: adminProcedure
    .input(z.object({ id }))
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).revokeAuthKey(input.id);
      await audit(
        ctx.viewer.username,
        "key.revoke",
        "Beitrittsschlüssel",
        input.id,
      );
    }),

  api: adminProcedure.query(async () => {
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
      await audit(ctx.viewer.username, "key.create", "API-Schlüssel");
      return { key };
    }),

  revokeApi: adminProcedure
    .input(z.object({ id, prefix: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const connection = await getConnection();
      if (isOurs(input.prefix, connection?.apiKey))
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Diesen Schlüssel benutzt die Oberfläche selbst.",
        });
      await (await headscale()).revokeApiKey(input);
      await audit(
        ctx.viewer.username,
        "key.revoke",
        "API-Schlüssel",
        input.prefix,
      );
    }),

  /** Ersetzt den Schlüssel, mit dem die Oberfläche auf Headscale zugreift. */
  renewOwn: adminProcedure.mutation(async ({ ctx }) => {
    if (env.HEADSCALE_API_KEY)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message:
          "Der Schlüssel kommt aus der Umgebungsvariable HEADSCALE_API_KEY. Ersetze ihn dort.",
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
    await audit(ctx.viewer.username, "key.renew", "API-Schlüssel");
    // Der neue Schlüssel gilt schon. Bleibt der alte liegen, ist das kein Abbruch.
    const oldRevoked = !old
      ? false
      : await (await headscale()).revokeApiKey(old).then(
          () => true,
          () => false,
        );
    return { oldRevoked };
  }),

  oauth: adminProcedure.query(async () => (await headscale()).oauthClients()),

  createOAuth: adminProcedure
    .input(
      z.object({
        description: z.string().trim().max(200),
        scopes: z.array(z.string()).min(1, "Wähle mindestens ein Recht."),
        tags: z.array(tag),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const created = await (await headscale()).createOAuthClient(input);
      await audit(
        ctx.viewer.username,
        "key.create",
        "OAuth-Client",
        input.description,
      );
      return created;
    }),

  deleteOAuth: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      await (await headscale()).deleteOAuthClient(input.id);
      await audit(ctx.viewer.username, "key.revoke", "OAuth-Client", input.id);
    }),
});
