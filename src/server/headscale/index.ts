import "server-only";

import { getI18n } from "~/i18n/server";
import { generationOf } from "~/lib/headscale-types";
import { getConnection } from "~/server/settings";
import type { HeadscaleClient } from "./client";
import { HeadscaleError, http } from "./http";
import { forgetAnswers, share } from "./share";
import { v0Client } from "./v0";
import { v1Client } from "./v1";
import { fetchVersion, forgetVersion } from "./version";

export { generationOf } from "~/lib/headscale-types";
export { HeadscaleError } from "./http";
export { fetchVersion } from "./version";
export type { HeadscaleClient } from "./client";

async function open(url: string, apiKey: string) {
  const version = await fetchVersion(url);
  const { direct, shared } = share(http(url, apiKey), `${url} ${apiKey}`);
  const create = generationOf(version) === "0.30" ? v0Client : v1Client;
  return { client: create(direct, version), shared: create(shared, version) };
}

export const connect = async (
  url: string,
  apiKey: string,
): Promise<HeadscaleClient> => (await open(url, apiKey)).client;

let cached:
  ({ id: string; at: number } & Awaited<ReturnType<typeof open>>) | undefined;

/**
 * Remembers the version briefly, so that not every query fetches it again.
 *
 * `shared` is for what pages show and ask for all the time: answers may then be
 * up to a second old. Decisions need the current state.
 */
export async function headscale({
  shared = false,
} = {}): Promise<HeadscaleClient> {
  const connection = await getConnection();
  if (!connection)
    throw new HeadscaleError((await getI18n()).t("errors.notConnected"), 0);
  const id = `${connection.url} ${connection.apiKey}`;
  if (cached?.id !== id || Date.now() - cached.at >= 30_000)
    cached = {
      id,
      at: Date.now(),
      ...(await open(connection.url, connection.apiKey)),
    };
  return shared ? cached.shared : cached.client;
}

export function forgetConnection() {
  forgetVersion();
  cached = undefined;
  forgetAnswers();
}
