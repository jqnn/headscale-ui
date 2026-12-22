import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { MessageKey } from "~/i18n";
import {
  adminProcedure,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import { audit } from "~/server/audit";
import { checkProvider } from "~/server/auth/oidc";
import {
  apply,
  prepareRecordsFile,
  preview,
  readState,
  restartAndWait,
  restartBlocker,
  restoreRevision,
  revisionDiff,
  saveRecords,
} from "~/server/config/service";
import { controller } from "~/server/control";
import { setSetting } from "~/server/settings";

const edit = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("changes"),
    changes: z.record(z.string(), z.unknown()),
  }),
  z.object({ kind: z.literal("text"), text: z.string().max(1024 * 1024) }),
]);
const records = z.array(
  z.object({
    name: z.string().trim().toLowerCase(),
    type: z.string(),
    value: z.string().trim(),
  }),
);

export const configRouter = createTRPCRouter({
  get: protectedProcedure.query(async () => {
    const state = await readState();
    return { ...state, canRestart: controller().canRestart };
  }),

  preview: adminProcedure.input(edit).mutation(({ input }) => preview(input)),

  commit: adminProcedure
    .input(z.object({ edit, hash: z.string() }))
    .mutation(({ input, ctx }) =>
      apply(input.edit, input.hash, ctx.viewer.username),
    ),

  saveRecords: adminProcedure
    .input(z.object({ records }))
    .mutation(({ input, ctx }) =>
      saveRecords(input.records, ctx.viewer.username),
    ),

  prepareRecordsFile: adminProcedure.mutation(() => prepareRecordsFile()),

  testProvider: adminProcedure
    .input(
      z.object({
        issuer: z.string().url("errors.notUrl" satisfies MessageKey),
      }),
    )
    .mutation(({ input }) => checkProvider(input.issuer)),

  restart: adminProcedure.mutation(async ({ ctx }) => {
    const blocker = await restartBlocker();
    if (blocker) throw new TRPCError({ code: "CONFLICT", message: blocker });
    const problem = await restartAndWait();
    await audit(
      ctx.viewer.username,
      "headscale.restart",
      undefined,
      problem ?? undefined,
    );
    if (problem)
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: problem });
    await setSetting("config.restartPending", false);
  }),

  /** Wenn sich die Version nicht feststellen lässt, sagt sie der Admin. */
  confirmUpgrade: adminProcedure.mutation(() =>
    setSetting("headscale.generation", "0.30"),
  ),

  confirmRestart: adminProcedure.mutation(() =>
    setSetting("config.restartPending", false),
  ),

  history: adminProcedure.query(({ ctx }) =>
    ctx.db.configRevision.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        createdAt: true,
        actor: true,
        summary: true,
        outcome: true,
        detail: true,
      },
    }),
  ),
  diff: adminProcedure
    .input(z.object({ id: z.string() }))
    .query(({ input }) => revisionDiff(input.id)),
  restore: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ input, ctx }) =>
      restoreRevision(input.id, ctx.viewer.username),
    ),

  audit: adminProcedure.query(({ ctx }) =>
    ctx.db.auditEvent.findMany({ orderBy: { at: "desc" }, take: 200 }),
  ),
});
