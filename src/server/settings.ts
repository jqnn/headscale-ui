import "server-only";

import type { Locale } from "~/i18n/config";
import type { Generation } from "~/lib/headscale-types";
import type { NewsKind, Reported } from "~/lib/news";
import type { Role } from "~/lib/roles";
import { env } from "~/env";
import { db } from "~/server/db";
import type { Channels } from "~/server/notify/send";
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
    /** Also "file:<path>", then it is stored in a file. */
    clientSecret?: string;
    /** By hand, for providers without (correct) discovery. */
    endpoints?: {
      authorization?: string;
      token?: string;
      userinfo?: string;
      jwks?: string;
      endSession?: string;
    };
    scope?: string;
    /** Additional parameters for the sign-in page, e.g. prompt. */
    params?: Record<string, string>;
    /** When signing out, also end the session at the provider. */
    signOut?: boolean;
    /** Anyone without an account gets one with this role. */
    autoCreate?: boolean;
    defaultRole?: Role;
    /** Claim of the provider that contains the role. */
    roleClaim?: string;
  };
  /** Look up missing profile pictures at gravatar.com. */
  gravatar: boolean;
  /** Saved, but Headscale is still running with the old state. */
  "config.restartPending": boolean;
  backup: {
    nightly: boolean;
    /** When it last worked, or when it was turned on. */
    last: string;
    failure?: { at: string; text: string };
  };
  notifications: {
    /** Of whoever saved it last: there is no browser that could say. */
    locale: Locale;
    /** Address of this interface, for links. */
    origin: string;
    channels: Channels;
    kinds: NewsKind[];
  };
  "notifications.state": Reported & {
    /** Since when Headscale does not answer. */
    downSince?: string;
    /** Latest versions, as of the last time anyone asked. */
    latest?: { at: string; headscale: string | null; ui: string | null };
    /** Why the last message did not arrive, and when to try again. */
    failure?: { at: string; text: string; retryAt: string; tries: number };
    lastSent?: string;
  };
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
