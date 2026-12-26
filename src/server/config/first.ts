import "server-only";

import { existsSync } from "node:fs";
import { access, constants, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { env } from "~/env";
import { getI18n } from "~/i18n/server";
import { validate } from "~/lib/config/document";
import { firstConfig } from "~/lib/config/first";
import { isIp } from "~/lib/ip";
import { audit } from "~/server/audit";
import { controller } from "~/server/control";
import { Explained } from "~/server/explained";
import { exclusive } from "./progress";
import { crashReason, restartAndWait } from "./service";

/** Where this interface looks for Headscale. */
export const addresses = () =>
  env.HEADSCALE_URL
    ? [env.HEADSCALE_URL]
    : ["http://headscale:8080", "http://127.0.0.1:8080"];

/** There is a place for config.yaml, but nobody has put one there yet. */
export const canBegin = async (): Promise<boolean> =>
  !existsSync(env.HEADSCALE_CONFIG_PATH) &&
  access(
    dirname(env.HEADSCALE_CONFIG_PATH),
    constants.W_OK | constants.X_OK,
  ).then(
    () => true,
    () => false,
  );

/** The port on which Headscale has to listen, so that we find it there. */
function portOf(address: string): string {
  const { protocol, hostname, port } = new URL(address);
  // From outside of Docker, it is the port of the server and not the one of the
  // container. HTTPS is up to whoever is in front of Headscale.
  const mapped =
    controller().kind === "docker" &&
    (hostname === "localhost" || isIp(hostname.replace(/^\[|\]$/g, "")));
  return (protocol === "http:" && !mapped && port) || "8080";
}

/**
 * Writes the first config.yaml, so that Headscale starts at all. Returns where
 * it can be found and why it is not running yet, or null if it is.
 */
export const begin = (
  answers: { serverUrl: string; baseDomain: string },
  actor: string,
) =>
  exclusive(async (): Promise<{ url: string; waiting: string | null }> => {
    const i18n = await getI18n();
    const { t } = i18n;
    if (!(await canBegin())) throw new Explained(t("errors.configThere"));
    const { kind, canRestart } = controller();
    // In a container of its own it has a name, otherwise it is right here.
    const url = addresses().at(kind === "docker" ? 0 : -1)!;
    const text = firstConfig({ ...answers, port: portOf(url) });
    const [problem] = validate(text, "0.30", i18n);
    if (problem) throw new Explained(problem.message);

    // "wx": whatever has appeared there in the meantime stays.
    await writeFile(env.HEADSCALE_CONFIG_PATH, text, {
      mode: 0o644,
      flag: "wx",
    });
    await audit(actor, "config.create", answers.serverUrl);
    if (!canRestart) return { url, waiting: t("setup.startNow") };
    // It has given up without the file, so that stopping it may fail.
    const waiting = await restartAndWait({ lenient: true, url });
    const crash = waiting && (await crashReason());
    if (crash) {
      // The next attempt starts from the beginning.
      await rm(env.HEADSCALE_CONFIG_PATH);
      throw new Explained(t("errors.firstStart", { reason: crash }));
    }
    return { url, waiting };
  });
