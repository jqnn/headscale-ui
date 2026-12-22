import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { MessageKey } from "~/i18n";
import { explainPolicyError } from "~/lib/policy/errors";
import { parsePolicy } from "~/lib/policy/model";
import {
  adminProcedure,
  createTRPCRouter,
  protectedProcedure,
} from "~/server/api/trpc";
import { audit } from "~/server/audit";
import { apply, readState } from "~/server/config/service";
import { controller } from "~/server/control";
import { headscale, HeadscaleError } from "~/server/headscale";

const text = z
  .string()
  .max(1024 * 1024, "errors.policyTooBig" satisfies MessageKey);

export const policyRouter = createTRPCRouter({
  get: protectedProcedure.query(async () => {
    const client = await headscale();
    const [policy, state] = await Promise.all([client.policy(), readState()]);
    // Bis 0.29 verrät nur die config.yaml, wo die Regeln liegen.
    const mode =
      policy.mode !== "unknown"
        ? policy.mode
        : ((state.file?.values["policy.mode"]?.value as
            "file" | "database" | undefined) ?? "unknown");
    return {
      text: policy.text,
      updated: policy.updated,
      mode,
      // Ohne eigenen Neustart ginge die Übernahme der Regeln verloren, und das
      // Netz stünde danach offen.
      canSwitch:
        mode === "file" &&
        state.access.state === "ok" &&
        controller().canRestart,
    };
  }),

  check: adminProcedure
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
        await (await headscale()).checkPolicy(input.text || "{}");
        return { ok: true, message: null };
      } catch (cause) {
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

  save: adminProcedure
    .input(z.object({ text, previous: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const client = await headscale();
      if ((await client.policy()).text !== input.previous)
        throw new TRPCError({
          code: "CONFLICT",
          message: ctx.i18n.t("errors.policyConflict"),
        });
      await client.setPolicy(input.text || "{}").catch((cause: unknown) => {
        if (cause instanceof HeadscaleError)
          throw new HeadscaleError(
            explainPolicyError(cause.message, ctx.i18n),
            cause.status,
          );
        throw cause;
      });
      await audit(ctx.viewer.username, "policy.save");
    }),

  /** Stellt von der Datei auf die Datenbank um und nimmt die Regeln mit. */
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
      const client = await headscale();
      // In der Datenbank können noch alte Regeln liegen.
      if (current.trim() || (await client.policy()).text.trim())
        await client.setPolicy(current.trim() ? current : "{}");
    } catch (error) {
      // Ohne Regeln wäre alles offen, deshalb zurück zur Datei.
      await switchTo("file");
      throw error;
    }
    await audit(ctx.viewer.username, "policy.move");
    return result;
  }),
});
