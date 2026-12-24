import { initTRPC, TRPCError } from "@trpc/server";
import { ZodError } from "zod";

import { getI18n } from "~/i18n/server";
import { roleCan, type Capability } from "~/lib/roles";
import { getViewer } from "~/server/auth/session";
import { ConfigConflict } from "~/server/config/service";
import { db } from "~/server/db";
import { HeadscaleError } from "~/server/headscale";
import { transformer } from "~/trpc/transformer";
import { errorId } from "./error-id";

export const createTRPCContext = async (opts: { headers: Headers }) => ({
  db,
  viewer: await getViewer(),
  i18n: await getI18n(),
  ...opts,
});

const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer,
  errorFormatter({ shape, error, ctx }) {
    const issue =
      error.cause instanceof ZodError ? error.cause.issues[0] : null;
    const id = errorId(error);
    return {
      ...shape,
      // Otherwise Zod reports a JSON list that nobody wants to read. Our own
      // checks put the key of the text there.
      message: issue
        ? (ctx?.i18n.lookup(issue.message) ?? issue.message)
        : id
          ? (ctx?.i18n.t("errors.internal") ?? shape.message)
          : shape.message,
      data: { ...shape.data, stack: undefined, errorId: id ?? undefined },
    };
  },
});

export const createCallerFactory = t.createCallerFactory;
export const createTRPCRouter = t.router;

/** Turns Headscale errors into understandable responses for the browser. */
const translateErrors = t.middleware(async ({ ctx, next }) => {
  const result = await next();
  if (result.ok) return result;
  const cause = result.error.cause;
  // Headscale passes on what its database says about a name that exists twice.
  if (
    cause instanceof HeadscaleError &&
    /unique constraint|not unique/i.test(cause.message)
  )
    throw new TRPCError({
      code: "CONFLICT",
      message: ctx.i18n.t("errors.nameTaken"),
      cause,
    });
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
      // Nobody here did anything wrong, and the message should say so.
      message:
        cause.status >= 500 && cause.status !== 501
          ? ctx.i18n.t("errors.headscaleSays", { message: cause.message })
          : cause.message,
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

/** Only for accounts whose role has one of these permissions. */
export const procedureFor = (...capabilities: Capability[]) =>
  protectedProcedure.use(({ ctx, next }) => {
    if (!capabilities.some((c) => roleCan(ctx.viewer.role, c)))
      throw new TRPCError({
        code: "FORBIDDEN",
        message: ctx.i18n.t("errors.notAllowed"),
      });
    return next();
  });

/** Server, system, API keys and everything that affects them. */
export const adminProcedure = procedureFor("admin");
