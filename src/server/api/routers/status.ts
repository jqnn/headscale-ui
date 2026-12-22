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
    const [config, state] = await Promise.all([
      configAccess(),
      readState().catch(() => null),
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
    try {
      const client = await headscale();
      const [health, keys] = await Promise.all([
        client.health(),
        client.apiKeys(),
      ]);
      const own = keys.find((k) => isOurs(k.prefix, connection?.apiKey));
      return {
        ...base,
        online: true as const,
        version: client.version,
        health,
        keyExpiry: own?.expiry ?? null,
      };
    } catch (error) {
      return {
        ...base,
        online: false as const,
        /** Aus dem Protokoll, falls Headscale beim Start abbricht. */
        reason: await crashReason().catch(() => null),
        problem:
          error instanceof HeadscaleError
            ? error.message
            : ctx.i18n.t("errors.unexpected"),
      };
    }
  }),
});
