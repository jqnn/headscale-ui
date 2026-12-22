import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
  adminProcedure,
  createTRPCRouter,
  protectedProcedure,
  publicProcedure,
} from "~/server/api/trpc";
import { audit } from "~/server/audit";
import { clearFailures, limited, recordFailure } from "~/server/auth/limit";
import { checkProvider, redirectUri, ssoCredentials } from "~/server/auth/oidc";
import { hashPassword, verifyPassword } from "~/server/auth/password";
import {
  createSession,
  endOtherSessions,
  endSession,
} from "~/server/auth/session";
import { getSetting, setSetting } from "~/server/settings";
import { HIDDEN } from "~/lib/config/document";
import { password, username } from "./setup";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .email("Das ist keine E-Mail-Adresse.")
  .nullable();
const role = z.enum(["admin", "viewer"]);

export const authRouter = createTRPCRouter({
  me: protectedProcedure.query(({ ctx }) => ctx.viewer),

  login: publicProcedure
    .input(
      z.object({ username: z.string().trim(), password: z.string().max(200) }),
    )
    .mutation(async ({ input, ctx }) => {
      const key = `login:${input.username.toLowerCase()}`;
      if (limited(key))
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "Zu viele Versuche. Warte 10 Minuten.",
        });
      const account = await ctx.db.account.findUnique({
        where: { username: input.username },
      });
      if (
        !(await verifyPassword(input.password, account?.passwordHash)) ||
        !account
      ) {
        recordFailure(key);
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Benutzername oder Passwort stimmt nicht.",
        });
      }
      clearFailures(key);
      await createSession(account.id);
      await audit(account.username, "login");
    }),

  logout: publicProcedure.mutation(() => endSession()),

  changePassword: protectedProcedure
    .input(z.object({ current: z.string().max(200), next: password }))
    .mutation(async ({ input, ctx }) => {
      const account = await ctx.db.account.findUniqueOrThrow({
        where: { id: ctx.viewer.id },
      });
      if (
        account.passwordHash &&
        !(await verifyPassword(input.current, account.passwordHash))
      )
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Das bisherige Passwort stimmt nicht.",
        });
      await ctx.db.account.update({
        where: { id: account.id },
        data: { passwordHash: await hashPassword(input.next) },
      });
      await endOtherSessions(account.id);
      await audit(account.username, "account.password", account.username);
    }),

  // --- Konten der Oberfläche -----------------------------------------------
  accounts: adminProcedure.query(async ({ ctx }) => {
    const accounts = await ctx.db.account.findMany({
      orderBy: { createdAt: "asc" },
    });
    return accounts.map(({ passwordHash, ...a }) => ({
      ...a,
      hasPassword: passwordHash !== null,
    }));
  }),

  createAccount: adminProcedure
    .input(
      z
        .object({ username, email, password: password.nullable(), role })
        .refine((v) => v.password ?? v.email, {
          message: "Das Konto braucht ein Passwort oder eine E-Mail-Adresse.",
        }),
    )
    .mutation(async ({ input, ctx }) => {
      const taken = await ctx.db.account.findFirst({
        where: {
          OR: [
            { username: input.username },
            ...(input.email ? [{ email: input.email }] : []),
          ],
        },
      });
      if (taken)
        throw new TRPCError({
          code: "CONFLICT",
          message: "Benutzername oder E-Mail-Adresse ist schon vergeben.",
        });
      await ctx.db.account.create({
        data: {
          username: input.username,
          email: input.email,
          role: input.role,
          passwordHash: input.password
            ? await hashPassword(input.password)
            : null,
        },
      });
      await audit(
        ctx.viewer.username,
        "account.create",
        input.username,
        input.role,
      );
    }),

  updateAccount: adminProcedure
    .input(
      z.object({ id: z.string(), role, email, password: password.nullable() }),
    )
    .mutation(async ({ input, ctx }) => {
      if (input.id === ctx.viewer.id && input.role !== "admin")
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Dir selbst kannst du die Admin-Rechte nicht nehmen.",
        });
      const taken = input.email
        ? await ctx.db.account.findFirst({
            where: { email: input.email, id: { not: input.id } },
          })
        : null;
      if (taken)
        throw new TRPCError({
          code: "CONFLICT",
          message: "Diese E-Mail-Adresse gehört schon zu einem anderen Konto.",
        });
      const account = await ctx.db.account.update({
        where: { id: input.id },
        data: {
          role: input.role,
          email: input.email,
          ...(input.password
            ? { passwordHash: await hashPassword(input.password) }
            : {}),
        },
      });
      if (input.password && input.id !== ctx.viewer.id)
        await ctx.db.session.deleteMany({ where: { accountId: input.id } });
      await audit(
        ctx.viewer.username,
        "account.update",
        account.username,
        input.role,
      );
    }),

  deleteAccount: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      if (input.id === ctx.viewer.id)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Dein eigenes Konto kannst du nicht entfernen.",
        });
      const account = await ctx.db.account.delete({ where: { id: input.id } });
      await audit(ctx.viewer.username, "account.delete", account.username);
    }),

  // --- Anmeldung über den Identity Provider --------------------------------
  sso: adminProcedure.query(async () => {
    const sso = await getSetting("sso");
    return {
      enabled: sso?.enabled ?? false,
      useHeadscale: sso?.useHeadscale ?? true,
      issuer: sso?.issuer ?? "",
      clientId: sso?.clientId ?? "",
      clientSecret: sso?.clientSecret ? HIDDEN : "",
      redirectUri: await redirectUri(),
      ready: (await ssoCredentials()) !== null,
    };
  }),

  saveSso: adminProcedure
    .input(
      z.object({
        enabled: z.boolean(),
        useHeadscale: z.boolean(),
        issuer: z.string().trim(),
        clientId: z.string().trim(),
        clientSecret: z.string(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const next = {
        ...input,
        clientSecret:
          input.clientSecret === HIDDEN
            ? (await getSetting("sso"))?.clientSecret
            : input.clientSecret,
      };
      if (input.enabled) {
        const credentials = await ssoCredentials(next);
        const check = credentials
          ? await checkProvider(credentials.issuer)
          : null;
        if (!check?.ok)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              check?.message ??
              (input.useHeadscale
                ? "In Headscale ist noch kein Identity Provider eingerichtet."
                : "Trage Adresse, Client-ID und Secret ein."),
          });
      }
      await setSetting("sso", next);
      await audit(
        ctx.viewer.username,
        "sso.save",
        undefined,
        input.enabled ? "an" : "aus",
      );
    }),
});
