import "server-only";

import type { Locale } from "~/i18n/config";
import { inLanguage } from "~/i18n/server";
import type { News } from "~/lib/news";
import { isSetUp } from "~/server/auth/session";
import { nightlyBackup } from "~/server/backup";
import { syncGroups } from "~/server/groups";
import { tidyInvites } from "~/server/invites";
import { log } from "~/server/log";
import { notify } from "~/server/notify";
import { getConnection, getSetting } from "~/server/settings";
import { endAccess } from "~/server/temporary";

const EVERY = 60_000;

/**
 * What this interface does without anyone asking, in this order. Whatever a
 * step returns is news that people may want to be told about.
 */
const STEPS: Record<string, () => Promise<News[]>> = {
  endAccess,
  syncGroups,
  tidyInvites,
  nightlyBackup,
};

/** What went wrong last. The same again a minute later is no news. */
const failures = new Map<string, string>();

async function round() {
  if (!(await isSetUp()) || !(await getConnection())) return;
  const locale: Locale = (await getSetting("notifications"))?.locale ?? "en";
  await inLanguage(locale, async () => {
    const happened: News[] = [];
    for (const [name, step] of Object.entries(STEPS))
      try {
        happened.push(...(await step()));
        failures.delete(name);
      } catch (error) {
        // The others are not to blame, and in a minute there is another try.
        const { message } = error as Error;
        if (failures.get(name) !== message)
          log.warn("background", "step failed", { step: name, error });
        failures.set(name, message);
      }
    await notify(happened);
  });
}

const shared = globalThis as { headscaleUiBackground?: true };

/** Runs for as long as the server does, one round after the other. */
export function startBackground() {
  if (shared.headscaleUiBackground) return;
  shared.headscaleUiBackground = true;
  const next = () => setTimeout(() => void again(), EVERY).unref();
  const again = async () => {
    await round().catch((error: unknown) =>
      log.warn("background", "round failed", { error }),
    );
    next();
  };
  next();
}
