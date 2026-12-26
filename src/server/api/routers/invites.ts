import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { MessageKey } from "~/i18n";
import { authIdFrom } from "~/lib/join";
import { USER_NAME } from "~/lib/validate";
import {
  createTRPCRouter,
  procedureFor,
  publicProcedure,
} from "~/server/api/trpc";
import { audit } from "~/server/audit";
import { appUrl } from "~/server/auth/session";
import { publicUrl, readState } from "~/server/config/service";
import { headscale } from "~/server/headscale";
import {
  createInvite,
  joinKey,
  joinProgress,
  joinWaiting,
  listInvites,
  openInvite,
  revokeInvite,
} from "~/server/invites";
import { getConnection } from "~/server/settings";

const DAY = 86_400_000;

const people = procedureFor("people");

/** Links with which others bring their devices into the network themselves. */
export const invitesRouter = createTRPCRouter({
  list: people.query(listInvites),

  create: people
    .input(
      z.object({
        /** An existing person, or the name of a new one. */
        person: z.union([
          z.object({ id: z.string().regex(/^\d+$/) }),
          z.object({
            name: z
              .string()
              .trim()
              .min(1, "errors.nameMissing" satisfies MessageKey)
              .regex(USER_NAME, "errors.userName" satisfies MessageKey),
          }),
        ]),
        devices: z.number().int().min(1).max(100),
        days: z.number().int().min(1).max(365),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const { username: actor } = ctx.viewer;
      const client = await headscale();
      const wanted = input.person;
      if ("name" in wanted) {
        await client.createUser({ name: wanted.name });
        await audit(actor, "user.create", wanted.name);
      }
      const person = (await client.users()).find((u) =>
        "name" in wanted
          ? u.name === wanted.name && u.provider === "local"
          : u.id === wanted.id,
      );
      if (!person)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: ctx.i18n.t("errors.personGone"),
        });
      const { devices, days } = input;
      const expiresAt = new Date(Date.now() + days * DAY);
      const token = await createInvite({ person, devices, expiresAt, actor });
      await audit(actor, "invite.create", person.name, String(devices));
      // Behind the #, the token stays out of the logs of proxies and servers.
      return { link: `${await appUrl()}/join#${token}`, expiresAt };
    }),

  revoke: people
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const invite = await revokeInvite(input.id);
      if (invite)
        await audit(ctx.viewer.username, "invite.revoke", invite.personName);
    }),
});

/** From the link. It takes the place of signing in. */
const invited = publicProcedure.input(z.object({ token: z.string().max(100) }));

/**
 * For the page behind the link, and nothing else. Everything is a mutation,
 * because the address of a query ends up in logs.
 */
export const joinRouter = createTRPCRouter({
  /** null: the link does not work (any more). */
  open: invited.mutation(async ({ input }) => {
    const invite = await openInvite(input.token);
    if (!invite) return null;
    const [state, connection] = await Promise.all([
      readState().catch(() => null),
      getConnection(),
    ]);
    return { ...invite, url: publicUrl(state, connection?.url) ?? "" };
  }),

  key: invited
    .input(z.object({ slot: z.string().min(16).max(100) }))
    .mutation(({ input }) => joinKey(input.token, input.slot)),

  progress: invited
    .input(z.object({ id: z.string() }))
    .mutation(({ input }) => joinProgress(input.token, input.id)),

  /** For devices whose app shows a page with a command. */
  register: invited
    .input(z.object({ request: z.string().trim().max(1000) }))
    .mutation(({ input, ctx }) => {
      const authId = authIdFrom(input.request);
      if (!authId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: ctx.i18n.t("errors.noAuthId"),
        });
      return joinWaiting(input.token, authId);
    }),
});
