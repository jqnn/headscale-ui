import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { MessageKey } from "~/i18n";
import { NEWS_KINDS } from "~/lib/news";
import { EMAIL, isWebAddress, NTFY_TOPIC } from "~/lib/validate";
import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";
import { audit } from "~/server/audit";
import { appUrl } from "~/server/auth/session";
import { sendTest } from "~/server/notify";
import { masked, unmasked } from "~/server/notify/send";
import { getSetting, setSetting, type Settings } from "~/server/settings";

const secret = z.string().max(500).optional();
const address = z
  .string()
  .trim()
  .refine(isWebAddress, "errors.httpUrl" satisfies MessageKey);
const email = z
  .string()
  .trim()
  .regex(EMAIL, "errors.email" satisfies MessageKey);

const channel = z.discriminatedUnion("name", [
  z.object({
    name: z.literal("ntfy"),
    value: z.object({
      server: address,
      topic: z
        .string()
        .trim()
        .regex(NTFY_TOPIC, "errors.topic" satisfies MessageKey),
      token: secret,
    }),
  }),
  z.object({
    name: z.literal("email"),
    value: z.object({
      host: z.string().trim().min(1).max(255),
      port: z.number().int().min(1).max(65535),
      user: z.string().trim().max(255).optional(),
      password: secret,
      from: email,
      to: z
        .array(email)
        .min(1, "errors.mailTo" satisfies MessageKey)
        .max(20),
    }),
  }),
  z.object({
    name: z.literal("webhook"),
    value: z.object({ url: address }),
  }),
]);

const saved = async (): Promise<Settings["notifications"]> =>
  (await getSetting("notifications")) ?? {
    locale: "en",
    origin: "",
    channels: {},
    kinds: [...NEWS_KINDS],
  };

export const notificationsRouter = createTRPCRouter({
  get: adminProcedure.query(async () => {
    const { channels, kinds } = await saved();
    const state = await getSetting("notifications.state");
    return {
      channels: masked(channels),
      kinds,
      lastSent: state?.lastSent ?? null,
      failure: state?.failure
        ? { at: state.failure.at, text: state.failure.text }
        : null,
    };
  }),

  /** Only what works is saved: a test message goes out first. */
  save: adminProcedure.input(channel).mutation(async ({ input, ctx }) => {
    const before = await saved();
    const next = unmasked({ [input.name]: input.value }, before.channels);
    const origin = await appUrl();
    const [problem] = await sendTest(next, origin);
    if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem });
    await setSetting("notifications", {
      ...before,
      locale: ctx.i18n.locale,
      origin,
      channels: { ...before.channels, ...next },
    });
    await forgetFailure();
    await audit(ctx.viewer.username, "notifications.save", input.name, "on");
  }),

  remove: adminProcedure
    .input(z.object({ name: z.enum(["ntfy", "email", "webhook"]) }))
    .mutation(async ({ input: { name }, ctx }) => {
      const before = await saved();
      const channels = { ...before.channels };
      delete channels[name];
      await setSetting("notifications", { ...before, channels });
      await forgetFailure();
      await audit(ctx.viewer.username, "notifications.save", name, "off");
    }),

  setKinds: adminProcedure
    .input(z.array(z.enum(NEWS_KINDS)))
    .mutation(async ({ input, ctx }) => {
      await setSetting("notifications", {
        ...(await saved()),
        locale: ctx.i18n.locale,
        kinds: input,
      });
      await audit(ctx.viewer.username, "notifications.save");
    }),
});

/** After a change, whatever is waiting may go out right away. */
async function forgetFailure() {
  const state = await getSetting("notifications.state");
  if (state?.failure)
    await setSetting("notifications.state", { ...state, failure: undefined });
}
