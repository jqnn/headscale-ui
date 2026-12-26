import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { MessageKey } from "~/i18n";
import { explainPolicyError } from "~/lib/policy/errors";
import { parsePolicy } from "~/lib/policy/model";
import {
  adminProcedure,
  createTRPCRouter,
  procedureFor,
} from "~/server/api/trpc";
import { audit } from "~/server/audit";
import { apply, readState } from "~/server/config/service";
import { controller } from "~/server/control";
import { knownPeople } from "~/server/groups";
import { headscale, HeadscaleError } from "~/server/headscale";
import {
  policyMode,
  policyRevision,
  savePolicy,
  withBans,
  writePolicy,
} from "~/server/policy";

const text = z
  .string()
  .max(1024 * 1024, "errors.policyTooBig" satisfies MessageKey);

export const policyRouter = createTRPCRouter({
  get: procedureFor("read").query(async () => {
    const client = await headscale({ shared: true });
    const [policy, state] = await Promise.all([client.policy(), readState()]);
    const mode = policyMode(policy.mode, state);
    return {
      text: policy.text,
      updated: policy.updated,
      mode,
      // Without a restart of our own, the transferred rules would be lost and
      // the network would be open afterwards.
      canSwitch:
        mode === "file" &&
        state.access.state === "ok" &&
        controller().canRestart,
    };
  }),

  /** Whom the identity provider has named groups for, and which. */
  provider: procedureFor("policy").query(async () =>
    knownPeople(await headscale({ shared: true })),
  ),

  check: procedureFor("policy")
    .input(z.object({ text }))
    .mutation(async ({ input, ctx }) => {
      const { error } = parsePolicy(input.text);
      if (error)
        return {
          ok: false,
          message: ctx.i18n.t("errors.line", {
            line: error.line,
            message: ctx.i18n.t(`policyErrors.syntax.${error.code}`),
          }),
        };
      try {
        const client = await headscale();
        const { text: before } = await client.policy();
        await client.checkPolicy(
          await withBans(before, input.text || "{}", client),
        );
        return { ok: true, message: null };
      } catch (cause) {
        if (cause instanceof TRPCError)
          return { ok: false, message: cause.message };
        if (
          cause instanceof HeadscaleError &&
          cause.status !== 0 &&
          cause.status !== 401
        )
          return {
            ok: false,
            message: explainPolicyError(cause.message, ctx.i18n),
          };
        throw cause;
      }
    }),

  save: procedureFor("policy")
    .input(
      z.object({
        text,
        previous: z.string(),
        /** The text is an earlier state that is brought back. */
        restored: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await savePolicy(input.text, {
        actor: ctx.viewer.username,
        previous: input.previous,
        why: input.restored ? "restored" : undefined,
      });
    }),

  history: procedureFor("audit", "policy").query(({ ctx }) =>
    ctx.db.policyRevision.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, createdAt: true, actor: true, summary: true },
    }),
  ),
  revision: procedureFor("audit", "policy")
    .input(z.object({ id: z.string() }))
    .query(({ input }) => policyRevision(input.id)),

  /** Switches from the file to the database and takes the rules along. */
  moveToDatabase: adminProcedure.mutation(async ({ ctx }) => {
    const [{ text: current }, state] = await Promise.all([
      (await headscale()).policy(),
      readState(),
    ]);
    if (!state.file || !controller().canRestart)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: ctx.i18n.t("errors.cannotMove"),
      });
    const switchTo = async (mode: "file" | "database") =>
      apply(
        { kind: "changes", changes: { "policy.mode": mode } },
        (await readState()).file!.hash,
        ctx.viewer.username,
      );
    const result = await switchTo("database");
    if (result.outcome !== "applied") return result;
    try {
      // The database may still contain old rules.
      if (current.trim() || (await (await headscale()).policy()).text.trim())
        await writePolicy(current, {
          actor: ctx.viewer.username,
          moved: true,
        });
    } catch (error) {
      // Without rules everything would be open, so go back to the file.
      await switchTo("file");
      throw error;
    }
    await audit(ctx.viewer.username, "policy.move");
    return result;
  }),
});
