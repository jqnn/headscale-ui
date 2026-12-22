import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";

import { getI18n } from "~/i18n/server";
import { getViewer } from "~/server/auth/session";
import { ConfigConflict } from "~/server/config/service";
import { db } from "~/server/db";
import { HeadscaleError } from "~/server/headscale";

export const createTRPCContext = async (opts: { headers: Headers }) => ({
  db,
  viewer: await getViewer(),
  i18n: await getI18n(),
  ...opts,
});

const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error, ctx }) {
    const issue =
      error.cause instanceof ZodError ? error.cause.issues[0] : null;
    return {
      ...shape,
      // Zod meldet sonst eine JSON-Liste, die niemand lesen will.
      // Unsere eigenen Prüfungen nennen dort den Schlüssel des Textes.
      message: issue
        ? (ctx?.i18n.lookup(issue.message) ?? issue.message)
        : shape.message,
      data: { ...shape.data, stack: undefined },
    };
  },
});

export const createCallerFactory = t.createCallerFactory;
export const createTRPCRouter = t.router;

/** Macht aus Fehlern von Headscale verständliche Antworten für den Browser. */
const translateErrors = t.middleware(async ({ ctx, next }) => {
  const result = await next();
  if (result.ok) return result;
  const cause = result.error.cause;
  if (cause instanceof HeadscaleError)
    throw new TRPCError({
      code:
        cause.status === 0 || cause.status === 401
          ? "BAD_GATEWAY"
          : cause.status === 404
            ? "NOT_FOUND"
            : cause.status === 501
              ? "NOT_IMPLEMENTED"
              : "BAD_REQUEST",
      message: cause.message,
      cause,
    });
  if (cause instanceof ConfigConflict)
    throw new TRPCError({
      code: "CONFLICT",
      message: ctx.i18n.t("errors.configConflict"),
    });
  return result;
});

export const publicProcedure = t.procedure.use(translateErrors);

export const protectedProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!ctx.viewer)
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: ctx.i18n.t("errors.signIn"),
    });
  return next({ ctx: { ...ctx, viewer: ctx.viewer } });
});

/** Für alles, was etwas ändert oder Geheimnisse zeigt. */
export const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.viewer.role !== "admin")
    throw new TRPCError({
      code: "FORBIDDEN",
      message: ctx.i18n.t("errors.viewOnly"),
    });
  return next();
});
