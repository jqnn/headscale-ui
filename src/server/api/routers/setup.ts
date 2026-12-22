import { timingSafeEqual } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { env } from "~/env";
import {
  adminProcedure,
  createTRPCRouter,
  publicProcedure,
} from "~/server/api/trpc";
import { audit } from "~/server/audit";
import { limited, recordFailure } from "~/server/auth/limit";
import { hashPassword } from "~/server/auth/password";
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
  .min(2, "Der Benutzername braucht mindestens 2 Zeichen.")
  .max(40, "Der Benutzername darf höchstens 40 Zeichen haben.");
export const password = z
  .string()
  .min(10, "Das Passwort braucht mindestens 10 Zeichen.")
  .max(200, "Das Passwort darf höchstens 200 Zeichen haben.");

const httpUrl = z
  .string()
  .trim()
  .url("Gib eine Adresse mit http:// oder https:// an.")
  .regex(/^https?:\/\//, "Gib eine Adresse mit http:// oder https:// an.");

export const setupRouter = createTRPCRouter({
  createAdmin: publicProcedure
    .input(z.object({ code: z.string().trim(), username, password }))
    .mutation(async ({ input, ctx }) => {
      if (await isSetUp())
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Es gibt schon ein Admin-Konto. Melde dich an.",
        });
      if (limited("setup"))
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "Zu viele Versuche. Warte 10 Minuten.",
        });
      const [given, wanted] = [
        Buffer.from(input.code),
        Buffer.from(setupCode()),
      ];
      if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
        recordFailure("setup");
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Der Einrichtungscode stimmt nicht.",
        });
      }
      const passwordHash = await hashPassword(input.password);
      const account = await ctx.db.account.create({
        data: { username: input.username, passwordHash, role: "admin" },
      });
      clearSetupCode();
      await createSession(account.id);
      await audit(
        account.username,
        "account.create",
        account.username,
        "Einrichtung",
      );
    }),

  /** Was die Oberfläche von allein herausfindet. */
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
        // nächste Adresse versuchen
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
          message:
            "Der API-Schlüssel ließ sich nicht automatisch erstellen. Trage einen von Hand ein.",
        });
      const client = await connect(input.url, apiKey);
      // Erst ein echter Zugriff zeigt, ob der Schlüssel gilt.
      await client.users();
      await setSetting("headscale.url", input.url);
      await setSetting("headscale.apiKey", apiKey);
      forgetConnection();
      await audit(ctx.viewer.username, "headscale.connect", input.url);
      return { version };
    }),
});
