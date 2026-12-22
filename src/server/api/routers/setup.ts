import { timingSafeEqual } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { MessageKey } from "~/i18n";
import { env } from "~/env";
import {
  adminProcedure,
  createTRPCRouter,
  publicProcedure,
} from "~/server/api/trpc";
import { audit } from "~/server/audit";
import { limited, recordFailure } from "~/server/auth/limit";
import { hashPassword } from "~/server/auth/password";
import { externalIdentity } from "~/server/auth/external";
import { createSession, isSetUp } from "~/server/auth/session";
import { configAccess } from "~/server/config/service";
import { controller, createApiKeyLocally } from "~/server/control";
import {
  connect,
  fetchVersion,
  forgetConnection,
  generationOf,
} from "~/server/headscale";
import { clearSetupCode, setupCode } from "~/server/secrets";
import { getConnection, setSetting } from "~/server/settings";

export const username = z
  .string()
  .trim()
  .min(2, "errors.usernameShort" satisfies MessageKey)
  .max(40, "errors.usernameLong" satisfies MessageKey);
export const password = z
  .string()
  .min(10, "errors.passwordShort" satisfies MessageKey)
  .max(200, "errors.passwordLong" satisfies MessageKey);

const httpUrl = z
  .string()
  .trim()
  .url("errors.httpUrl" satisfies MessageKey)
  .regex(/^https?:\/\//, "errors.httpUrl" satisfies MessageKey);

export const setupRouter = createTRPCRouter({
  createAdmin: publicProcedure
    .input(z.object({ code: z.string().trim(), username, password }))
    .mutation(async ({ input, ctx }) => {
      if (await isSetUp())
        throw new TRPCError({
          code: "FORBIDDEN",
          message: ctx.i18n.t("errors.alreadySetUp"),
        });
      if (limited("setup"))
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: ctx.i18n.t("errors.tooManyTries"),
        });
      const [given, wanted] = [
        Buffer.from(input.code),
        Buffer.from(setupCode()),
      ];
      if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
        recordFailure("setup");
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: ctx.i18n.t("errors.badCode"),
        });
      }
      const passwordHash = await hashPassword(input.password);
      const identity = await externalIdentity(ctx.headers);
      const account = await ctx.db.account.create({
        data: {
          username: input.username,
          passwordHash,
          role: "owner",
          // Behind a proxy you are the owner afterwards even without a password.
          subject: identity && `${identity.issuer} ${identity.id}`,
          email: identity?.email,
          displayName: identity?.name,
          picture: identity?.picture,
        },
      });
      clearSetupCode();
      await createSession(account.id);
      await audit(
        account.username,
        "account.create",
        account.username,
        "setup",
      );
    }),

  /** What the interface finds out on its own. */
  probe: adminProcedure.query(async () => {
    const candidates = env.HEADSCALE_URL
      ? [env.HEADSCALE_URL]
      : ["http://headscale:8080", "http://127.0.0.1:8080"];
    let found: { url: string; version: string } | null = null;
    for (const url of candidates) {
      try {
        found = { url, version: await fetchVersion(url) };
        break;
      } catch {
        // try the next address
      }
    }
    const control = controller();
    return {
      found,
      connected: (await getConnection()) !== null,
      fixedUrl: env.HEADSCALE_URL !== undefined,
      canCreateKey: control.run !== null,
      control: control.kind,
      config: await configAccess(),
    };
  }),

  connect: adminProcedure
    .input(z.object({ url: httpUrl, apiKey: z.string().trim().optional() }))
    .mutation(async ({ input, ctx }) => {
      const version = await fetchVersion(input.url);
      const apiKey =
        input.apiKey ?? (await createApiKeyLocally(generationOf(version)));
      if (!apiKey)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: ctx.i18n.t("errors.noAutoKey"),
        });
      const client = await connect(input.url, apiKey);
      // Only a real request shows whether the key is valid.
      await client.users();
      await setSetting("headscale.url", input.url);
      await setSetting("headscale.apiKey", apiKey);
      forgetConnection();
      await audit(ctx.viewer.username, "headscale.connect", input.url);
      return { version };
    }),
});
