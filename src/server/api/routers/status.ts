import { env } from "~/env";
import { isOurs } from "~/lib/api-key";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { configAccess, crashReason, readState } from "~/server/config/service";
import { controller } from "~/server/control";
import { headscale, HeadscaleError } from "~/server/headscale";
import { getConnection } from "~/server/settings";

export const statusRouter = createTRPCRouter({
  /** Überblick für Kopfzeile, Hinweise und Systemseite. */
  get: protectedProcedure.query(async ({ ctx }) => {
    const connection = await getConnection();
    const control = controller();
    const ask = async () => {
      const client = await headscale();
      const [health, keys] = await Promise.all([
        client.health(),
        client.apiKeys(),
      ]);
      return { version: client.version, health, keys };
    };
    const [config, state, answer] = await Promise.all([
      configAccess(),
      readState().catch(() => null),
      ask().catch((error: unknown) => ({ error })),
    ]);
    const publicUrl = state?.file?.values.server_url?.value;
    const base = {
      url: connection?.url ?? null,
      /** Adresse für Geräte; fällt auf die interne zurück. */
      publicUrl:
        typeof publicUrl === "string" && publicUrl
          ? publicUrl
          : (connection?.url ?? null),
      baseDomain:
        state?.file?.values["dns.magic_dns"]?.value &&
        typeof state.file.values["dns.base_domain"]?.value === "string"
          ? state.file.values["dns.base_domain"].value
          : "",
      generation: state?.generation ?? null,
      restartPending: state?.file?.restartPending ?? false,
      upgrade: state?.file?.upgrade ?? null,
      control: control.kind,
      canRestart: control.canRestart,
      canCheck: control.run !== null,
      config,
      keyFromEnv: env.HEADSCALE_API_KEY !== undefined,
    };
    if ("error" in answer)
      return {
        ...base,
        online: false as const,
        /** Aus dem Protokoll, falls Headscale beim Start abbricht. */
        reason: await crashReason().catch(() => null),
        problem:
          answer.error instanceof HeadscaleError
            ? answer.error.message
            : ctx.i18n.t("errors.unexpected"),
      };
    const { version, health, keys } = answer;
    const own = keys.find((k) => isOurs(k.prefix, connection?.apiKey));
    return {
      ...base,
      online: true as const,
      version,
      health,
      keyExpiry: own?.expiry ?? null,
    };
  }),
});
