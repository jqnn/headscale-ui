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
  // Self-built versions are called "dev" and correspond to the latest state.
  if (!match) return "0.30";
  const [major, minor] = [Number(match[1]), Number(match[2])];
  return major === 0 && minor < 30 ? "0.29" : "0.30";
}

export async function fetchVersion(url: string): Promise<string> {
  const { version } = await http(url)<{ version: string }>("/version", {
    timeoutMs: 4000,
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

/** Remembers the version briefly, so that not every query fetches it again. */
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
  cached = undefined;
}
