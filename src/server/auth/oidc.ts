import "server-only";

import { readFile } from "node:fs/promises";
import * as client from "openid-client";
import { parseDocument } from "yaml";

import { getI18n } from "~/i18n/server";
import { env } from "~/env";
import { appUrl } from "~/server/auth/session";
import { getSetting, type Settings } from "~/server/settings";

export const FLOW_COOKIE = "hsui_oidc";

export type SsoCredentials = {
  issuer: string;
  clientId: string;
  clientSecret: string;
};

/** Credentials for signing in to the interface, or null if turned off. */
export async function ssoCredentials(
  candidate?: Settings["sso"],
): Promise<SsoCredentials | null> {
  const sso = candidate ?? (await getSetting("sso"));
  if (!sso?.enabled) return null;
  if (!sso.useHeadscale)
    return sso.issuer && sso.clientId && sso.clientSecret
      ? {
          issuer: sso.issuer,
          clientId: sso.clientId,
          clientSecret: sso.clientSecret,
        }
      : null;
  try {
    const doc = parseDocument(
      await readFile(env.HEADSCALE_CONFIG_PATH, "utf8"),
    );
    const get = (k: string) => {
      const value: unknown = doc.getIn(["oidc", k]);
      return typeof value === "string" ? value : "";
    };
    let clientSecret = get("client_secret");
    const file = clientSecret.startsWith("file:")
      ? clientSecret.slice(5)
      : clientSecret
        ? null
        : get("client_secret_path");
    if (file) clientSecret = (await readFile(file, "utf8")).trim();
    const issuer = get("issuer");
    const clientId = get("client_id");
    return issuer && clientId && clientSecret
      ? { issuer, clientId, clientSecret }
      : null;
  } catch {
    return null;
  }
}

export async function configure(c: SsoCredentials) {
  const issuer = new URL(c.issuer);
  return client.discovery(issuer, c.clientId, c.clientSecret, undefined, {
    // Providers on the local network sometimes run without HTTPS. The admin
    // entered the address this way on purpose.
    execute:
      issuer.protocol === "http:" ? [client.allowInsecureRequests] : undefined,
  });
}

export const redirectUri = async () => `${await appUrl()}/api/auth/callback`;

export type ProviderCheck =
  | { ok: false; message: string }
  | { ok: true; pkce: boolean; scopes: string[]; claims: string[] };

/** Checks whether an identity provider responds at the address. */
export async function checkProvider(issuer: string): Promise<ProviderCheck> {
  const { t } = await getI18n();
  const url = `${issuer.replace(/\/+$/, "")}/.well-known/openid-configuration`;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!response.ok)
      return {
        ok: false,
        message: t("errors.providerStatus", { url, status: response.status }),
      };
    const meta = (await response.json()) as {
      issuer?: string;
      code_challenge_methods_supported?: string[];
      scopes_supported?: string[];
      claims_supported?: string[];
    };
    if (meta.issuer !== issuer)
      return {
        ok: false,
        message: t("errors.providerIssuer", { issuer: String(meta.issuer) }),
      };
    return {
      ok: true,
      pkce: meta.code_challenge_methods_supported?.includes("S256") ?? false,
      scopes: meta.scopes_supported ?? [],
      claims: meta.claims_supported ?? [],
    };
  } catch {
    return { ok: false, message: t("errors.providerSilent", { issuer }) };
  }
}
