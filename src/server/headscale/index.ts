import "server-only";

import { getI18n } from "~/i18n/server";
import type { Generation } from "~/lib/headscale-types";
import { getConnection } from "~/server/settings";
import type { HeadscaleClient } from "./client";
import { HeadscaleError, http } from "./http";
import { v0Client } from "./v0";
import { v1Client } from "./v1";

export { HeadscaleError } from "./http";
export type { HeadscaleClient } from "./client";

export function generationOf(version: string): Generation {
  const match = /^v?(\d+)\.(\d+)/.exec(version);
  // Selbst gebaute Versionen heißen "dev" und entsprechen dem neuesten Stand.
  if (!match) return "0.30";
  const [major, minor] = [Number(match[1]), Number(match[2])];
  return major === 0 && minor < 30 ? "0.29" : "0.30";
}

let asked: { url: string; at: number; version: Promise<string> } | undefined;

/** Requests that arrive at the same time share one answer. */
export function fetchVersion(url: string): Promise<string> {
  if (asked?.url === url && Date.now() - asked.at < 1000) return asked.version;
  const version = http(url)<{ version: string }>("/version", {
    timeoutMs: 4000,
  }).then((answer) => answer.version);
  const request = { url, at: Date.now(), version };
  asked = request;
  // An error only applies to those already waiting.
  version.catch(() => {
    if (asked === request) asked = undefined;
  });
  return version;
}

export async function connect(
  url: string,
  apiKey: string,
): Promise<HeadscaleClient> {
  const version = await fetchVersion(url);
  const request = http(url, apiKey);
  return generationOf(version) === "0.29"
    ? v1Client(request, version)
    : v0Client(request, version);
}

let cached: { id: string; at: number; client: HeadscaleClient } | undefined;

/** Merkt sich die Version kurz, damit nicht jede Abfrage sie neu holt. */
export async function headscale(): Promise<HeadscaleClient> {
  const connection = await getConnection();
  if (!connection)
    throw new HeadscaleError((await getI18n()).t("errors.notConnected"), 0);
  const id = `${connection.url} ${connection.apiKey}`;
  if (cached?.id === id && Date.now() - cached.at < 30_000)
    return cached.client;
  const client = await connect(connection.url, connection.apiKey);
  cached = { id, at: Date.now(), client };
  return client;
}

export function forgetConnection() {
  asked = undefined;
  cached = undefined;
}
