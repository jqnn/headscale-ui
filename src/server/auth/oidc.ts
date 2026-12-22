import "server-only";

import { readFile } from "node:fs/promises";
import * as client from "openid-client";
import { parseDocument } from "yaml";

import { getI18n } from "~/i18n/server";
import { env } from "~/env";
import { appUrl } from "~/server/auth/session";
import { getSetting, type Settings } from "~/server/settings";

export const FLOW_COOKIE = "hsui_oidc";
export const DEFAULT_SCOPE = "openid profile email";

type Sso = Settings["sso"];
export type SsoCredentials = {
  issuer: string;
  clientId: string;
  clientSecret: string;
};
/** Whom Headscale lets into the network. Also applies to new accounts here. */
export type Restrictions = {
  domains: string[];
  emails: string[];
  groups: string[];
};

/** The `oidc` section of config.yaml, in old or new notation. */
async function headscaleOidc() {
  const doc = parseDocument(await readFile(env.HEADSCALE_CONFIG_PATH, "utf8"));
  const text = (key: string) => {
    const value: unknown = doc.getIn(["oidc", key]);
    return typeof value === "string" ? value : "";
  };
  const list = (...keys: string[]) =>
    keys.flatMap((key) => {
      const node = doc.getIn(["oidc", key]) as { toJSON?: () => unknown };
      const value = node?.toJSON?.();
      return Array.isArray(value) ? value.map(String) : [];
    });
  return { text, list };
}

const fromFile = async (path: string) => (await readFile(path, "utf8")).trim();

/** "file:<path>" as in Headscale from 0.30 on, otherwise the secret itself. */
const resolveSecret = (value: string) =>
  value.startsWith("file:") ? fromFile(value.slice(5)) : value;

/** Credentials for signing in to the interface, or null if turned off. */
export async function ssoCredentials(
  candidate?: Sso,
): Promise<SsoCredentials | null> {
  const sso = candidate ?? (await getSetting("sso"));
  if (!sso?.enabled) return null;
  try {
    if (!sso.useHeadscale)
      return sso.issuer && sso.clientId && sso.clientSecret
        ? {
            issuer: sso.issuer,
            clientId: sso.clientId,
            clientSecret: await resolveSecret(sso.clientSecret),
          }
        : null;
    const { text } = await headscaleOidc();
    const secret = text("client_secret");
    const file = text("client_secret_path");
    const clientSecret = secret
      ? await resolveSecret(secret)
      : file && (await fromFile(file));
    const issuer = text("issuer");
    const clientId = text("client_id");
    return issuer && clientId && clientSecret
      ? { issuer, clientId, clientSecret }
      : null;
  } catch {
    return null;
  }
}

export async function restrictions(sso: Sso): Promise<Restrictions | null> {
  if (!sso.useHeadscale) return null;
  const { list } = await headscaleOidc();
  return {
    domains: list("allowed_domains"),
    emails: list("allowed_emails", "allowed_users"),
    groups: list("allowed_groups"),
  };
}

/** As in Headscale: every list that is not empty must match. */
export function admits(
  { domains, emails, groups }: Restrictions,
  email: string | null,
  memberOf: unknown,
): boolean {
  const lower = (list: string[]) => list.map((item) => item.toLowerCase());
  const mine = Array.isArray(memberOf) ? memberOf.map(String) : [];
  return (
    (!domains.length ||
      (email !== null &&
        lower(domains).includes(email.slice(email.lastIndexOf("@") + 1)))) &&
    (!emails.length || (email !== null && lower(emails).includes(email))) &&
    (!groups.length || groups.some((group) => mine.includes(group)))
  );
}

const byHand = (sso: Sso | undefined) => {
  const { authorization, token, userinfo, jwks, endSession } =
    sso?.endpoints ?? {};
  return Object.fromEntries(
    Object.entries({
      authorization_endpoint: authorization,
      token_endpoint: token,
      userinfo_endpoint: userinfo,
      jwks_uri: jwks,
      end_session_endpoint: endSession,
    }).filter(([, url]) => url),
  ) as Partial<client.ServerMetadata>;
};

/** Are the manual values enough to not ask the provider at all? */
const complete = (meta: Partial<client.ServerMetadata>) =>
  !!(meta.authorization_endpoint && meta.token_endpoint && meta.jwks_uri);

export async function configure(
  { issuer, clientId, clientSecret }: SsoCredentials,
  sso?: Sso,
): Promise<client.Configuration> {
  const manual = byHand(sso);
  // Providers in the local network sometimes run without HTTPS. The admin
  // entered the address like that on purpose.
  const insecure = [issuer, ...Object.values(manual)].some(
    (url) => typeof url === "string" && url.startsWith("http:"),
  );
  let meta: client.ServerMetadata = { issuer, ...manual };
  if (!complete(manual)) {
    const found = await client.discovery(
      new URL(issuer),
      clientId,
      clientSecret,
      undefined,
      { execute: insecure ? [client.allowInsecureRequests] : undefined },
    );
    meta = { ...found.serverMetadata(), ...manual };
  }
  const methods = meta.token_endpoint_auth_methods_supported;
  const config = new client.Configuration(
    meta,
    clientId,
    clientSecret,
    methods && !methods.includes("client_secret_post")
      ? client.ClientSecretBasic(clientSecret)
      : client.ClientSecretPost(clientSecret),
  );
  if (insecure) client.allowInsecureRequests(config);
  return config;
}

export const redirectUri = async () => `${await appUrl()}/api/auth/callback`;

/** Sign-out page of the provider, or null if it is not wanted. */
export async function endSessionUrl(idToken: string): Promise<string | null> {
  const sso = await getSetting("sso");
  const credentials = sso?.signOut ? await ssoCredentials(sso) : null;
  if (!credentials) return null;
  const config = await configure(credentials, sso);
  if (!config.serverMetadata().end_session_endpoint) return null;
  return client.buildEndSessionUrl(config, {
    id_token_hint: idToken,
    post_logout_redirect_uri: `${await appUrl()}/login`,
  }).href;
}

export type ProviderCheck =
  | { ok: false; message: string }
  | {
      ok: true;
      pkce: boolean;
      scopes: string[];
      claims: string[];
      endSession: boolean;
    };

/** Checks whether the provider can be used the way it is configured. */
export async function checkSso(
  issuer: string,
  sso: Sso,
): Promise<ProviderCheck> {
  const manual = byHand(sso);
  return complete(manual)
    ? {
        ok: true,
        pkce: true,
        scopes: [],
        claims: [],
        endSession: !!manual.end_session_endpoint,
      }
    : checkProvider(issuer);
}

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
      end_session_endpoint?: string;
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
      endSession: !!meta.end_session_endpoint,
    };
  } catch {
    return { ok: false, message: t("errors.providerSilent", { issuer }) };
  }
}
