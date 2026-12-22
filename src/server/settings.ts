import "server-only";

import type { Generation } from "~/lib/headscale-types";
import { env } from "~/env";
import { db } from "~/server/db";
import { decrypt, encrypt } from "~/server/secrets";

/** Werte, die die Oberfläche sich selbst merkt. */
export type Settings = {
  "headscale.url": string;
  "headscale.apiKey": string;
  /** Zuletzt gesehene API-Generation. */
  "headscale.generation": Generation;
  /** Anmeldung an dieser Oberfläche über den Identity Provider. */
  sso: {
    enabled: boolean;
    /** true: Zugangsdaten aus der Headscale-Konfiguration verwenden. */
    useHeadscale: boolean;
    issuer?: string;
    clientId?: string;
    clientSecret?: string;
  };
  /** Gespeichert, aber Headscale läuft noch mit dem alten Stand. */
  "config.restartPending": boolean;
};

export async function getSetting<K extends keyof Settings>(
  key: K,
): Promise<Settings[K] | undefined> {
  const row = await db.setting.findUnique({ where: { key } });
  return row ? (JSON.parse(decrypt(row.value)) as Settings[K]) : undefined;
}

export async function setSetting<K extends keyof Settings>(
  key: K,
  value: Settings[K],
) {
  const sealed = encrypt(JSON.stringify(value));
  await db.setting.upsert({
    where: { key },
    create: { key, value: sealed },
    update: { value: sealed },
  });
}

/** Umgebungsvariablen gehen vor, damit Deployments reproduzierbar bleiben. */
export async function getConnection() {
  const url = env.HEADSCALE_URL ?? (await getSetting("headscale.url"));
  const apiKey =
    env.HEADSCALE_API_KEY ?? (await getSetting("headscale.apiKey"));
  return url && apiKey ? { url: url.replace(/\/+$/, ""), apiKey } : null;
}
