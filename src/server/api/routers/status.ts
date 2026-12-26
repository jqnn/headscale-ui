import { env } from "~/env";
import { isOurs } from "~/lib/api-key";
import { roleCan } from "~/lib/roles";
import { isRoutine, parseLog } from "~/lib/log-lines";
import {
  createTRPCRouter,
  procedureFor,
  protectedProcedure,
} from "~/server/api/trpc";
import {
  configAccess,
  crashReason,
  publicUrl,
  readState,
} from "~/server/config/service";
import { controller } from "~/server/control";
import { headscale, HeadscaleError } from "~/server/headscale";
import { getConnection } from "~/server/settings";

const LOG_LINES = 1000;
/** Most of them are requests that say nothing. */
const LINES_TO_READ = 10 * LOG_LINES;

export const statusRouter = createTRPCRouter({
  /** Overview for the header, notices and system page. */
  get: protectedProcedure.query(async ({ ctx }) => {
    const full = roleCan(ctx.viewer.role, "read");
    const connection = await getConnection();
    const control = controller();
    const ask = async () => {
      const client = await headscale({ shared: true });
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
    const base = {
      url: full ? (connection?.url ?? null) : null,
      publicUrl: publicUrl(state, connection?.url),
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
      hasLog: control.logs !== null,
      config: full ? config : ({ state: "ok" } as const),
      keyFromEnv: env.HEADSCALE_API_KEY !== undefined,
    };
    if ("error" in answer) {
      const { error } = answer;
      const answered = error instanceof HeadscaleError && error.status !== 0;
      return {
        ...base,
        online: false as const,
        /** It is running, but could not say what we asked for. */
        answered,
        /** From the log, in case Headscale aborts on startup. */
        reason:
          full && !answered ? await crashReason().catch(() => null) : null,
        problem: !full
          ? ""
          : error instanceof HeadscaleError
            ? error.message
            : ctx.i18n.t("errors.unexpected"),
      };
    }
    const { version, health, keys } = answer;
    const own = keys.find((k) => isOurs(k.prefix, connection?.apiKey));
    return {
      ...base,
      online: true as const,
      version,
      health: full ? health : { ...health, warnings: [] },
      keyExpiry: own?.expiry ?? null,
    };
  }),

  /** What Headscale has written lately. null: nothing says how to read it. */
  log: procedureFor("admin", "audit").query(async () => {
    const { logs } = controller();
    if (!logs) return null;
    return parseLog(await logs(LINES_TO_READ))
      .filter((line) => !isRoutine(line))
      .slice(-LOG_LINES);
  }),
});
