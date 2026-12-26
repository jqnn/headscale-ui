import "server-only";

import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

import { env } from "~/env";
import { contains, parsePrefix } from "~/lib/ip";
import { roleFrom } from "~/lib/roles";
import { log } from "~/server/log";
import type { Identity } from "./identity";

export type ExternalKind = "proxy" | "jwt";

/** Whether a service in front takes care of signing in. */
export const externalKind = (): ExternalKind | null =>
  env.JWT_AUTH_HEADER ? "jwt" : env.PROXY_AUTH_HEADER ? "proxy" : null;

/** Who is sitting in front of the browser according to proxy or JWT. */
export async function externalIdentity(
  headers: Headers,
): Promise<Identity | null> {
  const kind = externalKind();
  if (kind === "jwt") return fromJwt(headers);
  if (kind === "proxy") return fromProxy(headers);
  return null;
}

// --- Headers of a proxy ------------------------------------------------------

/**
 * The address of the direct remote end. Next does not pass it on, so our own
 * start (server/start.mjs) writes it into a header whose name is random on
 * every start and therefore cannot be forged.
 */
const peerOf = (headers: Headers) => {
  const name = process.env.HSUI_PEER_HEADER;
  return name ? headers.get(name) : null;
};

export function isTrusted(address: string | null, trusted: string[]): boolean {
  // "::ffff:10.0.0.1" is an IPv4 address on an IPv6 socket.
  const peer = parsePrefix(address?.replace(/^::ffff:(?=\d+\.)/i, "") ?? "");
  return (
    peer !== null &&
    trusted.some((entry) => {
      const range = parsePrefix(entry);
      return range !== null && contains(range, peer);
    })
  );
}

/** Node reads headers as Latin-1, but proxies send names as UTF-8. */
function decode(value: string): string {
  const bytes = Buffer.from(value, "latin1");
  const text = bytes.toString("utf8");
  return text.includes("\ufffd") ? value : text;
}

let warned = "";

export function fromProxy(headers: Headers): Identity | null {
  const read = (name: string | undefined) => {
    const value = name ? headers.get(name)?.trim() : "";
    return value ? decode(value) : null;
  };
  const id = read(env.PROXY_AUTH_HEADER);
  if (!id) return null;
  const peer = peerOf(headers);
  if (!isTrusted(peer, env.PROXY_AUTH_TRUSTED)) {
    // Otherwise it takes ages to find out why signing in does not work.
    if (warned !== String(peer))
      log.warn("auth", "ignored proxy header from untrusted address", {
        address: peer ?? "unknown",
        hint: "add it to PROXY_AUTH_TRUSTED if this is your proxy",
      });
    warned = String(peer);
    return null;
  }
  return {
    issuer: "proxy",
    id,
    username: id,
    email:
      read(env.PROXY_AUTH_EMAIL_HEADER)?.toLowerCase() ??
      (id.includes("@") ? id.toLowerCase() : null),
    name: read(env.PROXY_AUTH_NAME_HEADER),
    picture: webAddress(read(env.PROXY_AUTH_PICTURE_HEADER)),
    ...(env.PROXY_AUTH_ROLE_HEADER
      ? { role: roleFrom(list(read(env.PROXY_AUTH_ROLE_HEADER))) }
      : {}),
    ...(env.PROXY_AUTH_GROUPS_HEADER
      ? { groups: namesIn(list(read(env.PROXY_AUTH_GROUPS_HEADER))) }
      : {}),
  };
}

/** Several values in one header. */
const list = (value: string | null) => value?.split(/[,;|]/);

// --- Signed JWT --------------------------------------------------------------

let keys: { url: string; get: ReturnType<typeof createRemoteJWKSet> } | null =
  null;
const keySet = (url: string) => {
  if (keys?.url !== url) keys = { url, get: createRemoteJWKSet(new URL(url)) };
  return keys.get;
};

/** Only algorithms with a public key: with HS256 it would be the secret. */
const ALGORITHMS = [
  "RS256",
  "RS384",
  "RS512",
  "PS256",
  "PS384",
  "PS512",
  "ES256",
  "ES384",
  "ES512",
  "EdDSA",
  "Ed25519",
];

async function fromJwt(headers: Headers): Promise<Identity | null> {
  const token = headers
    .get(env.JWT_AUTH_HEADER!)
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, keySet(env.JWT_AUTH_JWKS_URL!), {
      issuer: env.JWT_AUTH_ISSUER,
      audience: env.JWT_AUTH_AUDIENCE,
      algorithms: ALGORITHMS,
      requiredClaims: ["exp", "sub"],
      clockTolerance: 30,
    });
    return fromClaims(
      payload,
      env.JWT_AUTH_ISSUER!,
      env.JWT_AUTH_ROLE_CLAIM,
      env.JWT_AUTH_GROUPS_CLAIM,
    );
  } catch (error) {
    log.warn("auth", "rejected token", { reason: (error as Error).message });
    return null;
  }
}

// --- Claims of a provider ----------------------------------------------------

const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

/** Names of groups, or null if there is nothing that could be some. */
const namesIn = (value: unknown): string[] | null =>
  Array.isArray(value) || text(value)
    ? [value].flat().flatMap((name) => text(name) ?? [])
    : null;

export function webAddress(value: unknown): string | null {
  const url = text(value);
  return url && /^https?:\/\//i.test(url) ? url : null;
}

/** Name of a claim, also nested: "groups" or "app.roles". */
export const claim = (
  claims: Record<string, unknown>,
  path: string,
): unknown =>
  path in claims
    ? claims[path]
    : path
        .split(".")
        .reduce<unknown>(
          (value, key) =>
            typeof value === "object" && value !== null
              ? (value as Record<string, unknown>)[key]
              : undefined,
          claims,
        );

export function fromClaims(
  claims: JWTPayload | Record<string, unknown>,
  issuer: string,
  roleClaim: string | undefined,
  groupsClaim = "groups",
): Identity | null {
  const id = text(claims.sub);
  if (!id) return null;
  const email = text(claims.email)?.toLowerCase() ?? null;
  return {
    issuer,
    id,
    username:
      text(claims.preferred_username) ??
      email?.split("@")[0] ??
      text(claims.name) ??
      id,
    email: claims.email_verified === false ? null : email,
    name: text(claims.name),
    picture: webAddress(claims.picture),
    ...(roleClaim ? { role: roleFrom(claim(claims, roleClaim)) } : {}),
    groups: namesIn(claim(claims, groupsClaim)),
  };
}
