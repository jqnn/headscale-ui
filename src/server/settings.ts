import "server-only";

import type { Generation } from "~/lib/headscale-types";
import { env } from "~/env";
import { db } from "~/server/db";
import { decrypt, encrypt } from "~/server/secrets";

/** Values that the interface remembers itself. */
export type Settings = {
  "headscale.url": string;
  "headscale.apiKey": string;
  /** Last API generation seen. */
  "headscale.generation": Generation;
  /** Sign-in to this interface through the identity provider. */
  sso: {
    enabled: boolean;
    /** true: use the credentials from the Headscale configuration. */
    useHeadscale: boolean;
    issuer?: string;
    clientId?: string;
    clientSecret?: string;
  };
  /** Saved, but Headscale is still running with the old state. */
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

/**
 * Environment variables take precedence, so that deployments stay reproducible.
 */
export async function getConnection() {
  const url = env.HEADSCALE_URL ?? (await getSetting("headscale.url"));
  const apiKey =
    env.HEADSCALE_API_KEY ?? (await getSetting("headscale.apiKey"));
  return url && apiKey ? { url: url.replace(/\/+$/, ""), apiKey } : null;
}
