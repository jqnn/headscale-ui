import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { MessageKey } from "~/i18n";
import { getI18n } from "~/i18n/server";
import { isArea, type Area } from "~/lib/audit-text";
import { OPTION } from "~/lib/config/catalog";
import { roleCan, sectionCapability, type Role } from "~/lib/roles";
import {
  adminProcedure,
  createTRPCRouter,
  procedureFor,
} from "~/server/api/trpc";
import { audit, auditEvents, type AuditEntry } from "~/server/audit";
import { checkProvider } from "~/server/auth/oidc";
import { forbidden } from "~/server/auth/person";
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
import { finished, progress } from "~/server/config/progress";
import { controller } from "~/server/control";
import { getSetting, setSetting } from "~/server/settings";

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

/** Actions that the history shows at once. */
const PAGE = 100;

/** Who may change any part of config.yaml. */
const editors = procedureFor("admin", "network", "features");

/** These values may also be used to sign in to the interface. */
const PROVIDER =
  /^oidc(\.(issuer|client_id|client_secret|client_secret_path))?$/;

async function requireEdit(input: z.infer<typeof edit>, role: Role) {
  if (roleCan(role, "admin")) return;
  if (input.kind === "text") throw await forbidden();
  const keys = Object.keys(input.changes);
  const allowed = keys.every((key) =>
    roleCan(role, sectionCapability(OPTION[key]?.section ?? keySection(key))),
  );
  if (!keys.length || !allowed) throw await forbidden();
  // Whoever swaps the provider could otherwise make themselves an admin.
  if (keys.some((key) => PROVIDER.test(key))) {
    const sso = await getSetting("sso");
    if (sso?.enabled && sso.useHeadscale)
      throw new TRPCError({
        code: "FORBIDDEN",
        message: (await getI18n()).t("errors.providerShared"),
      });
  }
}
/** Removing "oidc" as a whole is not in the catalog. */
const keySection = (key: string) => (key === "oidc" ? "oidc" : "system");

export const configRouter = createTRPCRouter({
  get: procedureFor("read").query(async () => {
    const state = await readState();
    return { ...state, canRestart: controller().canRestart };
  }),

  preview: editors.input(edit).mutation(async ({ input, ctx }) => {
    await requireEdit(input, ctx.viewer.role);
    return preview(input);
  }),

  commit: editors
    .input(z.object({ edit, hash: z.string() }))
    .mutation(async ({ input, ctx }) => {
      await requireEdit(input.edit, ctx.viewer.role);
      return apply(input.edit, input.hash, ctx.viewer.username);
    }),

  saveRecords: procedureFor("network")
    .input(z.object({ records }))
    .mutation(({ input, ctx }) =>
      saveRecords(input.records, ctx.viewer.username),
    ),

  prepareRecordsFile: procedureFor("network").mutation(() =>
    prepareRecordsFile(),
  ),

  testProvider: procedureFor("features")
    .input(
      z.object({
        issuer: z.string().url("errors.notUrl" satisfies MessageKey),
      }),
    )
    .mutation(({ input }) => checkProvider(input.issuer)),

  restart: adminProcedure.mutation(async ({ ctx }) => {
    const blocker = await restartBlocker();
    if (blocker) throw new TRPCError({ code: "CONFLICT", message: blocker });
    const problem = await restartAndWait().finally(finished);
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

  progress: procedureFor("read").query(progress),

  /** If the version cannot be determined, the admin provides it. */
  confirmUpgrade: adminProcedure
    .input(z.object({ version: z.enum(["0.29", "0.30"]) }))
    .mutation(({ input }) => setSetting("headscale.generation", input.version)),

  confirmRestart: adminProcedure.mutation(() =>
    setSetting("config.restartPending", false),
  ),

  history: procedureFor("audit").query(({ ctx }) =>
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
  diff: procedureFor("audit")
    .input(z.object({ id: z.string() }))
    .query(({ input }) => revisionDiff(input.id)),
  restore: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ input, ctx }) =>
      restoreRevision(input.id, ctx.viewer.username),
    ),

  audit: procedureFor("audit")
    .input(
      z.object({
        search: z.string().max(200).optional(),
        area: z.custom<Area>(isArea).optional(),
        /** Last event of the previous page. */
        cursor: z.string().optional(),
      }),
    )
    .query(async ({ input: { cursor, ...filter }, ctx }) => {
      const events: AuditEntry[] = [];
      // One more than is shown tells whether there is a next page.
      for await (const event of auditEvents(filter, ctx.i18n, cursor))
        if (events.push(event) > PAGE) break;
      const more = events.length > PAGE;
      if (more) events.pop();
      return { events, next: more ? events.at(-1)!.id : null };
    }),
});
