import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type {
  Account,
  PrismaClient,
} from "../../../../generated/prisma/client";
import type { I18n, MessageKey } from "~/i18n";
import { env } from "~/env";
import type { HsUser } from "~/lib/headscale-types";
import { assignable, ROLES } from "~/lib/roles";
import {
  adminProcedure,
  createTRPCRouter,
  procedureFor,
  protectedProcedure,
  publicProcedure,
} from "~/server/api/trpc";
import { audit } from "~/server/audit";
import {
  acceptCode,
  confirmFactor,
  factorUri,
  NO_FACTOR,
  recoveryCodesOf,
  startFactor,
} from "~/server/auth/factor";
import { clearFailures, limited, recordFailure } from "~/server/auth/limit";
import { roleOf } from "~/server/auth/identity";
import {
  checkSso,
  endSessionUrl,
  redirectUri,
  ssoCredentials,
} from "~/server/auth/oidc";
import { forbidden, linkedPerson, matchPerson } from "~/server/auth/person";
import { hashPassword, verifyPassword } from "~/server/auth/password";
import {
  appUrl,
  createSession,
  endOtherSessions,
  endSession,
  type Viewer,
} from "~/server/auth/session";
import { headscale } from "~/server/headscale";
import { log } from "~/server/log";
import { pictures } from "~/server/pictures";
import { getSetting, setSetting } from "~/server/settings";
import { HIDDEN } from "~/lib/config/document";
import { password, username } from "./setup";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .email("errors.email" satisfies MessageKey)
  .nullable();
const role = z.enum(ROLES);
const endpoint = z
  .string()
  .trim()
  .refine((url) => !url || /^https?:\/\/\S+$/.test(url), {
    message: "errors.notUrl" satisfies MessageKey,
  });

/** A file path is not secret and should stay visible. */
const shownSecret = (secret: string | undefined) =>
  !secret ? "" : secret.startsWith("file:") ? secret : HIDDEN;

/** The chosen person, provided no other account has them yet. */
async function personFor(
  personId: string | null,
  accountId: string,
  { db, i18n }: { db: PrismaClient; i18n: I18n },
): Promise<HsUser | null> {
  if (!personId) return null;
  const users = await (await headscale()).users();
  const person = users.find((u) => u.id === personId);
  if (!person)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: i18n.t("errors.personGone"),
    });
  const other = await db.account.findUnique({ where: { personId } });
  if (other && other.id !== accountId)
    throw new TRPCError({
      code: "CONFLICT",
      message: i18n.t("errors.personTaken", { name: other.username }),
    });
  return person;
}

const own = ({ db, viewer }: { db: PrismaClient; viewer: Viewer }) =>
  db.account.findUniqueOrThrow({ where: { id: viewer.id } });

/** So that a stolen session alone cannot take over the account. */
async function requirePassword(
  { id, passwordHash }: Account,
  password: string,
  { t }: I18n,
) {
  const key = `password:${id}`;
  if (limited(key))
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: t("errors.tooManyTries"),
    });
  if (!(await verifyPassword(password, passwordHash))) {
    recordFailure(key);
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: t("errors.badCurrentPassword"),
    });
  }
  clearFailures(key);
}

/** Whoever gets here knows the password, so there are few tries. */
async function requireCode(account: Account, code: string, { t }: I18n) {
  const key = `code:${account.id}`;
  if (limited(key, 5))
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: t("errors.tooManyTries"),
    });
  if (!(await acceptCode(account, code))) {
    recordFailure(key);
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: t("errors.badFactor"),
    });
  }
  clearFailures(key);
}

export const authRouter = createTRPCRouter({
  me: protectedProcedure.query(({ ctx }) => ctx.viewer),

  login: publicProcedure
    .input(
      z.object({
        username: z.string().trim(),
        password: z.string().max(200),
        /** From the app or a recovery code, once it was asked for. */
        code: z.string().max(40).optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const key = `login:${input.username.toLowerCase()}`;
      if (limited(key))
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: ctx.i18n.t("errors.tooManyTries"),
        });
      const account = await ctx.db.account.findUnique({
        where: { username: input.username },
      });
      if (
        !(await verifyPassword(input.password, account?.passwordHash)) ||
        !account
      ) {
        recordFailure(key);
        // Not UNAUTHORIZED: in the browser that means the session is over.
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: ctx.i18n.t("errors.badLogin"),
        });
      }
      clearFailures(key);
      if (account.totpSince) {
        if (!input.code) return { needsCode: true };
        await requireCode(account, input.code, ctx.i18n);
      }
      await createSession(account.id);
      await audit(account.username, "login");
      return { needsCode: false };
    }),

  /** Returns the address on which signing out continues. */
  logout: publicProcedure.mutation(async ({ ctx }) => {
    const { idToken } = await endSession();
    const url = idToken
      ? await endSessionUrl(idToken).catch((error: unknown) => {
          log.warn("auth", "could not sign out at provider", { error });
          return null;
        })
      : ctx.viewer && ctx.viewer.via !== "session"
        ? (env.AUTH_LOGOUT_URL ?? null)
        : null;
    return { url };
  }),

  changePassword: protectedProcedure
    .input(z.object({ current: z.string().max(200), next: password }))
    .mutation(async ({ input, ctx }) => {
      const account = await own(ctx);
      if (account.passwordHash)
        await requirePassword(account, input.current, ctx.i18n);
      await ctx.db.account.update({
        where: { id: account.id },
        data: { passwordHash: await hashPassword(input.next) },
      });
      await endOtherSessions(account.id);
      await audit(account.username, "account.password", account.username);
    }),

  // --- Second factor --------------------------------------------------------
  factor: protectedProcedure.query(async ({ ctx }) => {
    const account = await own(ctx);
    return {
      since: account.totpSince,
      recoveryCodes: recoveryCodesOf(account).length,
    };
  }),

  /** Returns what the app needs. Nothing is turned on yet. */
  startFactor: protectedProcedure.mutation(async ({ ctx }) => {
    const account = await own(ctx);
    // Otherwise a stolen session would be enough to get rid of it.
    if (account.totpSince) throw await forbidden();
    const secret = await startFactor(account);
    const { host } = new URL(await appUrl());
    return { secret, uri: factorUri(secret, account.username, host) };
  }),

  confirmFactor: protectedProcedure
    .input(
      z.object({ code: z.string().max(40), password: z.string().max(200) }),
    )
    .mutation(async ({ input, ctx }) => {
      const account = await own(ctx);
      await requirePassword(account, input.password, ctx.i18n);
      const recoveryCodes = await confirmFactor(
        account,
        input.code.replace(/\s/g, ""),
      );
      if (!recoveryCodes)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: ctx.i18n.t("errors.badFactor"),
        });
      await endOtherSessions(account.id);
      await audit(account.username, "account.factorOn", account.username);
      return { recoveryCodes };
    }),

  stopFactor: protectedProcedure
    .input(z.object({ password: z.string().max(200) }))
    .mutation(async ({ input, ctx }) => {
      const account = await own(ctx);
      await requirePassword(account, input.password, ctx.i18n);
      await ctx.db.account.update({
        where: { id: account.id },
        data: NO_FACTOR,
      });
      await audit(account.username, "account.factorOff", account.username);
    }),

  /** For someone who lost their phone and the recovery codes. */
  resetFactor: procedureFor("accounts")
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const account = await ctx.db.account.findUniqueOrThrow({
        where: { id: input.id },
      });
      if (!assignable(ctx.viewer.role).includes(roleOf(account)))
        throw await forbidden();
      await ctx.db.account.update({
        where: { id: account.id },
        data: NO_FACTOR,
      });
      await audit(ctx.viewer.username, "account.factorReset", account.username);
    }),

  // --- Accounts of the interface -------------------------------------------
  accounts: procedureFor("accounts", "audit").query(async ({ ctx }) => {
    const accounts = await ctx.db.account.findMany({
      orderBy: { createdAt: "asc" },
    });
    // If Headscale is not running, only the names of the people are missing.
    const people = await headscale()
      .then((client) => client.users())
      .catch(() => []);
    const mayEdit = assignable(ctx.viewer.role);
    const picture = await pictures();
    const unclaimed = (person: HsUser | null) =>
      person && accounts.some((a) => a.personId === person.id) ? null : person;
    return accounts.map((a) => ({
      id: a.id,
      username: a.username,
      name: a.displayName,
      picture: picture(a.picture, a.email),
      email: a.email,
      role: roleOf(a),
      hasPassword: a.passwordHash !== null,
      secondFactor: a.totpSince !== null,
      lastLoginAt: a.lastLoginAt,
      // Shows in advance whom their account will find next time anyway.
      person: linkedPerson(a, people) ?? unclaimed(matchPerson(a, people)),
      editable: mayEdit.includes(roleOf(a)) || a.id === ctx.viewer.id,
    }));
  }),

  createAccount: procedureFor("accounts")
    .input(
      z
        .object({ username, email, password: password.nullable(), role })
        .refine((v) => v.password ?? v.email, {
          message: "errors.passwordOrEmail" satisfies MessageKey,
        }),
    )
    .mutation(async ({ input, ctx }) => {
      if (!assignable(ctx.viewer.role).includes(input.role))
        throw await forbidden();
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
          message: ctx.i18n.t("errors.accountTaken"),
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

  updateAccount: procedureFor("accounts")
    .input(
      z.object({
        id: z.string(),
        /** null: stays as it is. */
        role: role.nullable(),
        email,
        password: password.nullable(),
        personId: z.string().nullable(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const own = input.id === ctx.viewer.id;
      const before = await ctx.db.account.findUniqueOrThrow({
        where: { id: input.id },
      });
      const mayEdit = assignable(ctx.viewer.role);
      const nextRole = input.role ?? roleOf(before);
      if (!own && !mayEdit.includes(roleOf(before))) throw await forbidden();
      if (nextRole !== before.role) {
        if (own)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: ctx.i18n.t("errors.ownRole"),
          });
        if (!mayEdit.includes(nextRole)) throw await forbidden();
      }
      const taken = input.email
        ? await ctx.db.account.findFirst({
            where: { email: input.email, id: { not: input.id } },
          })
        : null;
      if (taken)
        throw new TRPCError({
          code: "CONFLICT",
          message: ctx.i18n.t("errors.emailTaken"),
        });
      const person = await personFor(input.personId, input.id, ctx);
      const account = await ctx.db.account.update({
        where: { id: input.id },
        data: {
          role: nextRole,
          email: input.email,
          personId: person?.id ?? null,
          personCreated: person && new Date(person.created),
          ...(input.password && !own
            ? { passwordHash: await hashPassword(input.password) }
            : {}),
        },
      });
      if (input.password && !own)
        await ctx.db.session.deleteMany({ where: { accountId: input.id } });
      await audit(
        ctx.viewer.username,
        "account.update",
        account.username,
        nextRole,
      );
    }),

  deleteAccount: procedureFor("accounts")
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      if (input.id === ctx.viewer.id)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: ctx.i18n.t("errors.ownAccount"),
        });
      const account = await ctx.db.account.findUniqueOrThrow({
        where: { id: input.id },
      });
      if (!assignable(ctx.viewer.role).includes(roleOf(account)))
        throw await forbidden();
      await ctx.db.account.delete({ where: { id: input.id } });
      await audit(ctx.viewer.username, "account.delete", account.username);
    }),

  /** There is always exactly one owner; the previous one becomes an admin. */
  transferOwnership: procedureFor("owner")
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      if (input.id === ctx.viewer.id) return;
      const [, account] = await ctx.db.$transaction([
        ctx.db.account.update({
          where: { id: ctx.viewer.id },
          data: { role: "admin" },
        }),
        ctx.db.account.update({
          where: { id: input.id },
          data: { role: "owner" },
        }),
      ]);
      await audit(ctx.viewer.username, "account.owner", account.username);
    }),

  // --- Profile pictures ------------------------------------------------------
  gravatar: protectedProcedure.query(
    async () => (await getSetting("gravatar")) ?? false,
  ),
  setGravatar: adminProcedure
    .input(z.boolean())
    .mutation(({ input }) => setSetting("gravatar", input)),

  // --- Sign-in through the identity provider -------------------------------
  sso: adminProcedure.query(async () => {
    const sso = await getSetting("sso");
    return {
      enabled: sso?.enabled ?? false,
      settings: {
        useHeadscale: sso?.useHeadscale ?? true,
        issuer: sso?.issuer ?? "",
        clientId: sso?.clientId ?? "",
        clientSecret: shownSecret(sso?.clientSecret),
        endpoints: {
          authorization: "",
          token: "",
          userinfo: "",
          jwks: "",
          endSession: "",
          ...sso?.endpoints,
        },
        scope: sso?.scope ?? "",
        params: sso?.params ?? {},
        signOut: sso?.signOut ?? false,
        autoCreate: sso?.autoCreate ?? false,
        defaultRole: sso?.defaultRole ?? "member",
        roleClaim: sso?.roleClaim ?? "",
      },
      redirectUri: await redirectUri(),
      signOutUri: `${await appUrl()}/login`,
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
        endpoints: z.object({
          authorization: endpoint,
          token: endpoint,
          userinfo: endpoint,
          jwks: endpoint,
          endSession: endpoint,
        }),
        scope: z
          .string()
          .trim()
          .refine((scope) => !scope || scope.split(/\s+/).includes("openid"), {
            message: "checks.openid" satisfies MessageKey,
          }),
        params: z.record(z.string(), z.string()),
        signOut: z.boolean(),
        autoCreate: z.boolean(),
        defaultRole: role,
        roleClaim: z.string().trim(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const next = {
        ...input,
        clientSecret:
          input.clientSecret === HIDDEN
            ? (await getSetting("sso"))?.clientSecret
            : input.clientSecret.trim(),
      };
      if (input.enabled) {
        const credentials = await ssoCredentials(next);
        const check = credentials
          ? await checkSso(credentials.issuer, next)
          : null;
        if (!check?.ok)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              check?.message ??
              (input.useHeadscale
                ? ctx.i18n.t("errors.noHeadscaleSso")
                : ctx.i18n.t("errors.ssoIncomplete")),
          });
        if (input.signOut && !check.endSession)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: ctx.i18n.t("errors.noEndSession"),
          });
      }
      await setSetting("sso", next);
      await audit(
        ctx.viewer.username,
        "sso.save",
        undefined,
        input.enabled ? "on" : "off",
      );
    }),
});
