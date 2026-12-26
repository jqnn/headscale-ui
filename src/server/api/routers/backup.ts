import { z } from "zod";

import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";
import { audit } from "~/server/audit";
import {
  backupState,
  backUp,
  deleteBackup,
  restoreBackup,
  setNightly,
} from "~/server/backup";

const one = z.object({ name: z.string() });

export const backupRouter = createTRPCRouter({
  get: adminProcedure.query(() => backupState()),

  create: adminProcedure.mutation(({ ctx }) => backUp(ctx.viewer.username)),

  restore: adminProcedure
    .input(one)
    .mutation(({ input, ctx }) =>
      restoreBackup(input.name, ctx.viewer.username),
    ),

  delete: adminProcedure
    .input(one)
    .mutation(({ input, ctx }) =>
      deleteBackup(input.name, ctx.viewer.username),
    ),

  setNightly: adminProcedure
    .input(z.boolean())
    .mutation(async ({ input, ctx }) => {
      await setNightly(input);
      await audit(
        ctx.viewer.username,
        "backup.nightly",
        undefined,
        input ? "on" : "off",
      );
    }),
});
