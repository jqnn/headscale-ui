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
import { headscale, HeadscaleError } from "~/server/headscale";

const text = z
  .string()
  .max(1024 * 1024, "errors.policyTooBig" satisfies MessageKey);

export const policyRouter = createTRPCRouter({
  get: procedureFor("read").query(async () => {
    const client = await headscale({ shared: true });
    const [policy, state] = await Promise.all([client.policy(), readState()]);
    // Up to 0.29, only config.yaml reveals where the rules are stored.
    const mode =
      policy.mode !== "unknown"
        ? policy.mode
        : ((state.file?.values["policy.mode"]?.value as
            "file" | "database" | undefined) ?? "unknown");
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

  save: procedureFor("policy")
    .input(z.object({ text, previous: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const client = await headscale();
      if ((await client.policy()).text !== input.previous)
        throw new TRPCError({
          code: "CONFLICT",
          message: ctx.i18n.t("errors.policyConflict"),
        });
      await client.setPolicy(input.text || "{}").catch((cause: unknown) => {
        if (!(cause instanceof HeadscaleError)) throw cause;
        const message = explainPolicyError(cause.message, ctx.i18n);
        // Some versions answer mistakes in the rules with 500, too. Once
        // explained, they are not a failure of Headscale.
        throw new HeadscaleError(
          message,
          message !== cause.message && cause.status >= 500 ? 400 : cause.status,
        );
      });
      await audit(ctx.viewer.username, "policy.save");
    }),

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
      const client = await headscale();
      // The database may still contain old rules.
      if (current.trim() || (await client.policy()).text.trim())
        await client.setPolicy(current.trim() ? current : "{}");
    } catch (error) {
      // Without rules everything would be open, so go back to the file.
      await switchTo("file");
      throw error;
    }
    await audit(ctx.viewer.username, "policy.move");
    return result;
  }),
});
